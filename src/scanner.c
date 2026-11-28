#include "tree_sitter/alloc.h"
#include "tree_sitter/array.h"
#include "tree_sitter/parser.h"

#include <stdint.h>
#include <string.h>

// Each tab counts as four columns, as in MoonScript's own parser.
#define TAB_WIDTH 4

enum TokenType {
  NEWLINE,
  INDENT,
  DEDENT,
  UNARY_MINUS,
  BINARY_MINUS,
  LONG_STRING,
  SAME_LINE_KEYWORD,
  ERROR_SENTINEL,
};

typedef struct {
  Array(uint16_t) indents;
} Scanner;

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static inline void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

static inline bool is_name_char(int32_t c) {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_';
}

static inline bool is_line_end(int32_t c) { return c == '\n' || c == '\r'; }

// Reads a word at the lexer's position and reports whether it is `else` or
// `elseif`. The scanner has already marked the token's end, so reading on
// only looks ahead.
static bool next_word_is_else(TSLexer *lexer) {
  const char *word = "else";
  for (int i = 0; word[i]; i++) {
    if (lexer->lookahead != word[i]) return false;
    advance(lexer);
  }
  if (!is_name_char(lexer->lookahead)) return true;
  const char *rest = "if";
  for (int i = 0; rest[i]; i++) {
    if (lexer->lookahead != rest[i]) return false;
    advance(lexer);
  }
  return !is_name_char(lexer->lookahead);
}

// Scans a Lua long string such as [[text]] or [==[text]==].
// A level-0 string that does not start with a line break must close on the
// same line, so that `[[0 for x in *row] for row in *rows]` still reads as
// a nested comprehension.
static bool scan_long_string(TSLexer *lexer) {
  if (lexer->lookahead != '[') return false;
  advance(lexer);
  unsigned level = 0;
  while (lexer->lookahead == '=') {
    level++;
    advance(lexer);
  }
  if (lexer->lookahead != '[') return false;
  advance(lexer);
  bool single_line = level == 0 && !is_line_end(lexer->lookahead);
  for (;;) {
    if (lexer->eof(lexer)) return false;
    if (single_line && is_line_end(lexer->lookahead)) return false;
    if (lexer->lookahead == ']') {
      advance(lexer);
      unsigned closing = 0;
      while (lexer->lookahead == '=' && closing < level) {
        closing++;
        advance(lexer);
      }
      if (closing == level && lexer->lookahead == ']') {
        advance(lexer);
        lexer->mark_end(lexer);
        lexer->result_symbol = LONG_STRING;
        return true;
      }
      continue;
    }
    advance(lexer);
  }
}

// The newline, indent and dedent tokens are all zero-width: the caller marks
// the token's end before calling this. The newline characters and any
// comments are left for the internal lexer as extras. If `in_comment` is
// true, the lexer is inside a comment that runs to the end of the line.
static bool scan_line_end(Scanner *scanner, TSLexer *lexer, const bool *valid_symbols, bool in_comment) {
  uint32_t indent = 0;
  bool at_eof = false;
  bool comment_line = in_comment;
  for (;;) {
    if (lexer->eof(lexer)) {
      at_eof = true;
      indent = 0;
      break;
    }
    int32_t c = lexer->lookahead;
    if (c == '\n') {
      indent = 0;
      comment_line = false;
      advance(lexer);
    } else if (c == '\r' || c == '\f') {
      advance(lexer);
    } else if (c == ' ') {
      indent++;
      advance(lexer);
    } else if (c == '\t') {
      indent += TAB_WIDTH;
      advance(lexer);
    } else if (comment_line) {
      advance(lexer);
    } else if (c == '-') {
      advance(lexer);
      if (lexer->lookahead != '-') break;
      comment_line = true;
    } else {
      break;
    }
  }

  bool is_else = !at_eof && next_word_is_else(lexer);
  uint16_t top = *array_back(&scanner->indents);

  if (indent < top || (at_eof && scanner->indents.size > 1)) {
    if (valid_symbols[DEDENT]) {
      array_pop(&scanner->indents);
      lexer->result_symbol = DEDENT;
      return true;
    }
    if (valid_symbols[NEWLINE] && !is_else) {
      lexer->result_symbol = NEWLINE;
      return true;
    }
    return false;
  }

  if (indent > top && !at_eof) {
    if (valid_symbols[INDENT] && !is_else) {
      array_push(&scanner->indents, (uint16_t)indent);
      lexer->result_symbol = INDENT;
      return true;
    }
    if (valid_symbols[NEWLINE] && !is_else) {
      lexer->result_symbol = NEWLINE;
      return true;
    }
    return false;
  }

  if (valid_symbols[NEWLINE] && !is_else) {
    lexer->result_symbol = NEWLINE;
    return true;
  }
  return false;
}

static bool read_word(TSLexer *lexer, const char *word) {
  for (int i = 0; word[i]; i++) {
    if (lexer->lookahead != word[i]) return false;
    advance(lexer);
  }
  return !is_name_char(lexer->lookahead);
}

// In `if done return x`, the condition can end without `then` if a `return`,
// `break` or `continue` follows on the same line.
static bool scan_same_line_keyword(TSLexer *lexer) {
  lexer->mark_end(lexer);
  bool found = false;
  switch (lexer->lookahead) {
    case 'r': found = read_word(lexer, "return"); break;
    case 'b': found = read_word(lexer, "break"); break;
    case 'c': found = read_word(lexer, "continue"); break;
    default: break;
  }
  if (!found) return false;
  lexer->result_symbol = SAME_LINE_KEYWORD;
  return true;
}

static bool scan(Scanner *scanner, TSLexer *lexer, const bool *valid_symbols) {
  if (valid_symbols[ERROR_SENTINEL]) return false;

  bool had_space = false;
  while (lexer->lookahead == ' ' || lexer->lookahead == '\t' || lexer->lookahead == '\f') {
    had_space = true;
    skip(lexer);
  }

  bool line_tokens = valid_symbols[NEWLINE] || valid_symbols[INDENT] || valid_symbols[DEDENT];

  if (lexer->eof(lexer) || is_line_end(lexer->lookahead)) {
    lexer->mark_end(lexer);
    return line_tokens && scan_line_end(scanner, lexer, valid_symbols, false);
  }

  if (lexer->lookahead == '-') {
    bool unary = valid_symbols[UNARY_MINUS];
    bool binary = valid_symbols[BINARY_MINUS];
    lexer->mark_end(lexer);
    advance(lexer);
    int32_t next = lexer->lookahead;
    if (next == '-') {
      // A comment runs to the end of the line.
      return line_tokens && scan_line_end(scanner, lexer, valid_symbols, true);
    }
    if (next == '=' || next == '>') return false;
    if (!unary && !binary) return false;
    bool space_after = next == ' ' || next == '\t' || is_line_end(next) || lexer->eof(lexer);
    // `f -1` passes -1 to f, while `f - 1` and `f-1` subtract.
    bool use_unary = unary && (!binary || (had_space && !space_after));
    lexer->mark_end(lexer);
    lexer->result_symbol = use_unary ? UNARY_MINUS : BINARY_MINUS;
    return true;
  }

  if (valid_symbols[SAME_LINE_KEYWORD] && (lexer->lookahead == 'r' || lexer->lookahead == 'b' || lexer->lookahead == 'c')) {
    return scan_same_line_keyword(lexer);
  }

  if (lexer->lookahead == '[' && valid_symbols[LONG_STRING]) {
    return scan_long_string(lexer);
  }

  return false;
}

void *tree_sitter_moonscript_external_scanner_create() {
  Scanner *scanner = ts_calloc(1, sizeof(Scanner));
  array_init(&scanner->indents);
  array_push(&scanner->indents, 0);
  return scanner;
}

void tree_sitter_moonscript_external_scanner_destroy(void *payload) {
  Scanner *scanner = (Scanner *)payload;
  array_delete(&scanner->indents);
  ts_free(scanner);
}

unsigned tree_sitter_moonscript_external_scanner_serialize(void *payload, char *buffer) {
  Scanner *scanner = (Scanner *)payload;
  unsigned size = 0;
  for (uint32_t i = 1; i < scanner->indents.size; i++) {
    if (size + sizeof(uint16_t) > TREE_SITTER_SERIALIZATION_BUFFER_SIZE) break;
    memcpy(buffer + size, &scanner->indents.contents[i], sizeof(uint16_t));
    size += sizeof(uint16_t);
  }
  return size;
}

void tree_sitter_moonscript_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
  Scanner *scanner = (Scanner *)payload;
  array_clear(&scanner->indents);
  array_push(&scanner->indents, 0);
  for (unsigned i = 0; i + sizeof(uint16_t) <= length; i += sizeof(uint16_t)) {
    uint16_t value;
    memcpy(&value, buffer + i, sizeof(uint16_t));
    array_push(&scanner->indents, value);
  }
}

bool tree_sitter_moonscript_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
  return scan((Scanner *)payload, lexer, valid_symbols);
}
