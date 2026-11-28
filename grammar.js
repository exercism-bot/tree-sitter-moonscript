/**
 * @file Tree-sitter grammar for MoonScript
 * @author Exercism
 * @license MIT
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const PREC = {
  COMMAND: -1,
  OR: 1,
  AND: 2,
  COMPARE: 3,
  BIT_OR: 4,
  BIT_XOR: 5,
  BIT_AND: 6,
  SHIFT: 7,
  CONCAT: 8,
  PLUS: 9,
  TIMES: 10,
  UNARY: 11,
  POWER: 12,
  CALL: 13,
};

const NAME = /[a-zA-Z_][a-zA-Z0-9_]*/;

const commaSep1 = (rule) => seq(rule, repeat(seq(',', rule)));

module.exports = grammar({
  name: 'moonscript',

  externals: $ => [
    $._newline,
    $._indent,
    $._dedent,
    $._unary_minus,
    $._binary_minus,
    $._long_string,
    $._same_line_keyword,
    $._error_sentinel,
  ],

  extras: $ => [/[ \t\r\n\f]/, $.comment],

  word: $ => $.identifier,

  conflicts: $ => [
    [$._argument_block],
    [$.return_statement],
    [$._table_item, $.table_comprehension],
    [$._simple_expression, $.parameter],
    [$._prefix, $.parameter],
  ],

  rules: {
    source_file: $ => seq(optional($.shebang), optional($._statements)),

    shebang: _ => token(seq('#!', /[^\r\n]*/)),

    _statements: $ => seq(
      $._statement,
      repeat(seq($._newline, $._statement)),
      optional($._newline),
    ),

    block: $ => seq($._indent, $._statements, $._dedent),

    _statement: $ => choice(
      $._bare_statement,
      $.decorated_statement,
    ),

    decorated_statement: $ => prec(1, seq(
      field('statement', $._bare_statement),
      field('decorator', choice($.if_decorator, $.unless_decorator, $.comprehension_decorator)),
    )),

    if_decorator: $ => prec.right(seq(
      'if',
      field('condition', $._expression),
      optional(seq('else', field('alternative', $._expression))),
    )),

    unless_decorator: $ => seq('unless', field('condition', $._expression)),

    comprehension_decorator: $ => prec.right(seq(
      choice($.for_in_clause, $.for_clause),
      repeat($._comprehension_clause),
    )),

    _bare_statement: $ => choice(
      $.import_statement,
      $.local_declaration,
      $.export_statement,
      $.return_statement,
      $.break_statement,
      $.continue_statement,
      $.assignment,
      $.update_assignment,
      $.expression_statement,
    ),

    import_statement: $ => seq(
      'import',
      commaSep1(choice($.identifier, $.method_import)),
      'from',
      field('source', $._expression),
    ),

    method_import: $ => seq('\\', $.identifier),

    local_declaration: $ => prec.right(seq(
      'local',
      choice(
        '*',
        '^',
        seq(
          field('names', alias($._name_list, $.variable_list)),
          optional(seq('=', field('values', alias($._expression_list, $.expression_list)))),
        ),
      ),
    )),

    export_statement: $ => prec.right(seq(
      'export',
      choice(
        '*',
        '^',
        $.class_declaration,
        seq(
          field('names', alias($._name_list, $.variable_list)),
          optional(seq('=', field('values', alias($._expression_list, $.expression_list)))),
        ),
      ),
    )),

    _name_list: $ => prec.right(commaSep1($.identifier)),

    return_statement: $ => seq(
      'return',
      optional(alias($._expression_list, $.expression_list)),
    ),

    break_statement: _ => 'break',

    continue_statement: _ => 'continue',

    assignment: $ => prec.right(1, seq(
      field('left', alias($._expression_list, $.variable_list)),
      '=',
      field('right', choice(
        alias($._expression_list, $.expression_list),
        $.table_block,
      )),
    )),

    update_assignment: $ => prec.right(seq(
      field('left', $._expression),
      field('operator', choice(
        '..=', '+=', '-=', '*=', '/=', '%=', '//=', '^=',
        'or=', 'and=', '&=', '|=', '>>=', '<<=',
      )),
      field('right', $._expression),
    )),

    expression_statement: $ => $._expression_list,

    _plain_expression_list: $ => prec.right(commaSep1($._expression)),

    _expression_list: $ => prec.right(commaSep1(choice($._expression, $.pair))),

    // Expressions

    _expression: $ => choice(
      $.if_expression,
      $.unless_expression,
      $.switch_expression,
      $.with_expression,
      $.for_expression,
      $.for_in_expression,
      $.while_expression,
      $.do_expression,
      $.class_declaration,
      $._simple_expression,
    ),

    _simple_expression: $ => choice(
      $._prefix,
      $.number,
      $.string,
      $.true,
      $.false,
      $.nil,
      $.table,
      $.comprehension,
      $.table_comprehension,
      $.function_definition,
      $.unary_expression,
      $.binary_expression,
      alias($._command_call, $.call),
    ),

    _prefix: $ => choice(
      $.identifier,
      $.self,
      $.self_field,
      $.class_field,
      $.vararg,
      $.parenthesized_expression,
      $.dot_index,
      $.index_expression,
      $.slice_expression,
      $.method_index,
      $.call,
      $.with_dot_index,
      $.with_method_index,
    ),

    // `.field` and `\\method` inside a `with` block refer to the `with` value.
    with_dot_index: $ => seq('.', field('property', alias($.identifier, $.property_identifier))),

    with_method_index: $ => seq('\\', field('method', alias($.identifier, $.property_identifier))),

    parenthesized_expression: $ => seq('(', $._expression, ')'),

    dot_index: $ => prec(PREC.CALL, seq(
      field('object', $._prefix),
      token.immediate('.'),
      field('property', alias($.identifier, $.property_identifier)),
    )),

    index_expression: $ => prec(PREC.CALL, seq(
      field('object', $._prefix),
      token.immediate('['),
      field('index', $._expression),
      ']',
    )),

    slice_expression: $ => prec(PREC.CALL, seq(
      field('object', $._prefix),
      token.immediate('['),
      optional(field('start', $._expression)),
      ',',
      optional(field('stop', $._expression)),
      optional(seq(',', field('step', $._expression))),
      ']',
    )),

    method_index: $ => prec(PREC.CALL, seq(
      field('object', choice($._prefix, $.string)),
      token.immediate('\\'),
      field('method', alias($.identifier, $.property_identifier)),
    )),

    call: $ => prec(PREC.CALL, seq(
      field('function', $._prefix),
      field('arguments', $.arguments),
    )),

    arguments: $ => choice(
      seq(
        token.immediate(prec(1, '(')),
        optional(seq(commaSep1(choice($._expression, $.pair)), optional(','))),
        ')',
      ),
      '!',
    ),

    _command_call: $ => prec.right(PREC.COMMAND, seq(
      field('function', $._prefix),
      field('arguments', alias($._command_arguments, $.arguments)),
    )),

    _command_arguments: $ => prec.right(seq(
      commaSep1(choice($._expression, $.pair)),
      optional(seq(',', optional(choice($.table_block, $._argument_block)))),
    )),

    // Arguments continued on indented lines after a trailing comma:
    //   assert span >= 0,
    //     'span must not be negative'
    _argument_block: $ => seq(
      $._indent,
      commaSep1($._expression),
      repeat(seq(',', $._newline, commaSep1($._expression))),
      $._dedent,
    ),

    self: _ => '@',

    self_field: $ => seq('@', alias(token.immediate(NAME), $.property_identifier)),

    class_field: $ => seq('@@', optional(alias(token.immediate(NAME), $.property_identifier))),

    vararg: _ => '...',

    unary_expression: $ => prec(PREC.UNARY, seq(
      field('operator', choice('not', '#', '~', alias($._unary_minus, '-'))),
      field('operand', $._expression),
    )),

    binary_expression: $ => {
      const table = [
        [prec.left, PREC.OR, 'or'],
        [prec.left, PREC.AND, 'and'],
        [prec.left, PREC.COMPARE, choice('==', '!=', '~=', '<', '>', '<=', '>=')],
        [prec.left, PREC.BIT_OR, '|'],
        [prec.left, PREC.BIT_AND, '&'],
        [prec.left, PREC.SHIFT, choice('<<', '>>')],
        [prec.right, PREC.CONCAT, '..'],
        [prec.left, PREC.PLUS, choice('+', alias($._binary_minus, '-'))],
        [prec.left, PREC.TIMES, choice('*', '/', '//', '%')],
        [prec.right, PREC.POWER, '^'],
      ];
      return choice(...table.map(([fn, p, op]) => fn(p, seq(
        field('left', $._expression),
        field('operator', op),
        field('right', $._expression),
      ))));
    },

    // Functions

    function_definition: $ => prec.right(seq(
      optional(field('parameters', $.parameters)),
      choice('->', '=>'),
      optional(field('body', choice($.block, $._statement))),
    )),

    parameters: $ => seq(
      '(',
      optional(seq(
        commaSep1(choice($.parameter, $.default_parameter)),
        optional(','),
      )),
      optional(seq('using', choice($.nil, commaSep1($.identifier)))),
      ')',
    ),

    parameter: $ => choice($.identifier, $.self_field, $.table, $.vararg),

    default_parameter: $ => seq(
      field('name', choice($.identifier, $.self_field, $.table)),
      '=',
      field('value', $._expression),
    ),

    // Tables

    table: $ => seq(
      '{',
      optional($._newline),
      optional(seq(
        $._table_item,
        repeat(seq($._table_separator, $._table_item)),
        optional($._table_separator),
      )),
      '}',
    ),

    _table_separator: $ => choice(',', $._newline, seq(',', $._newline)),

    _table_item: $ => choice($.pair, $._expression),

    pair: $ => choice(
      seq(
        field('key', choice(
          alias($.identifier, $.property_identifier),
          $.self_field,
          $.string,
          seq('[', $._expression, ']'),
        )),
        token.immediate(prec(1, ':')),
        field('value', choice($._expression, $.table_block)),
      ),
      $.shorthand_pair,
    ),

    shorthand_pair: $ => seq(':', alias(token.immediate(NAME), $.identifier)),

    table_block: $ => seq(
      $._indent,
      $._pair_line,
      repeat(seq($._newline, $._pair_line)),
      $._dedent,
    ),

    _pair_line: $ => seq(commaSep1($.pair), optional(',')),

    comprehension: $ => seq(
      '[',
      field('value', $._expression),
      repeat1($._comprehension_clause),
      ']',
    ),

    table_comprehension: $ => seq(
      '{',
      field('key', $._expression),
      optional(seq(',', field('value', $._expression))),
      repeat1($._comprehension_clause),
      '}',
    ),

    _comprehension_clause: $ => choice($.for_in_clause, $.for_clause, $.when_clause),

    for_in_clause: $ => seq(
      'for',
      field('names', $.name_list),
      'in',
      field('iterator', choice($.unpack, $._expression)),
    ),

    for_clause: $ => prec.right(seq(
      'for',
      field('name', $.identifier),
      '=',
      field('start', $._expression),
      ',',
      field('stop', $._expression),
      optional(seq(',', field('step', $._expression))),
    )),

    when_clause: $ => seq('when', field('condition', $._expression)),

    name_list: $ => commaSep1(choice($.identifier, $.table)),

    unpack: $ => seq('*', $._expression),

    // Control flow

    _body: $ => choice(
      $.block,
      seq('then', choice($.block, $._statement)),
      // `if done return x` needs no `then`, because the keyword ends the condition.
      seq($._same_line_keyword, choice($.return_statement, $.break_statement, $.continue_statement)),
    ),

    _loop_body: $ => choice(
      $.block,
      prec.right(seq('do', optional(choice($.block, $._statement)))),
    ),

    _condition: $ => choice(
      $._expression,
      alias($._condition_assignment, $.assignment),
    ),

    _condition_assignment: $ => seq(
      field('left', alias($._expression, $.variable_list)),
      '=',
      field('right', alias($._expression, $.expression_list)),
    ),

    if_expression: $ => prec.right(seq(
      'if',
      field('condition', $._condition),
      field('consequence', $._body),
      repeat(field('alternative', $.elseif_clause)),
      optional(field('alternative', $.else_clause)),
    )),

    unless_expression: $ => prec.right(seq(
      'unless',
      field('condition', $._condition),
      field('consequence', $._body),
      repeat(field('alternative', $.elseif_clause)),
      optional(field('alternative', $.else_clause)),
    )),

    elseif_clause: $ => prec.right(seq(
      'elseif',
      field('condition', $._condition),
      field('consequence', $._body),
    )),

    else_clause: $ => prec.right(seq(
      'else',
      field('body', choice($.block, $._statement)),
    )),

    switch_expression: $ => seq(
      'switch',
      field('value', $._expression),
      optional('do'),
      $._indent,
      $.when_branch,
      repeat(seq($._newline, $.when_branch)),
      optional(seq(optional($._newline), $.else_clause)),
      $._dedent,
    ),

    when_branch: $ => prec.right(seq(
      'when',
      field('values', alias($._plain_expression_list, $.expression_list)),
      field('body', $._body),
    )),

    with_expression: $ => prec.right(seq(
      'with',
      field('value', choice(
        alias($._expression_list, $.expression_list),
        $.assignment,
      )),
      field('body', $._loop_body),
    )),

    for_expression: $ => prec.right(seq(
      'for',
      field('name', $.identifier),
      '=',
      field('start', $._expression),
      ',',
      field('stop', $._expression),
      optional(seq(',', field('step', $._expression))),
      field('body', $._loop_body),
    )),

    for_in_expression: $ => prec.right(seq(
      'for',
      field('names', $.name_list),
      'in',
      field('iterator', choice($.unpack, alias($._plain_expression_list, $.expression_list))),
      field('body', $._loop_body),
    )),

    while_expression: $ => prec.right(seq(
      'while',
      field('condition', $._expression),
      field('body', $._loop_body),
    )),

    do_expression: $ => prec.right(seq('do', field('body', choice($.block, $._statement)))),

    class_declaration: $ => prec.right(seq(
      'class',
      optional(field('name', choice($.identifier, $.dot_index, $.self_field))),
      optional(seq('extends', field('superclass', $._expression))),
      optional(field('body', alias($.block, $.class_body))),
    )),

    // Literals

    true: _ => 'true',
    false: _ => 'false',
    nil: _ => 'nil',

    number: _ => token(choice(
      /0[xX][0-9a-fA-F]+([uU]?[lL][lL])?/,
      /[0-9]+[uU]?[lL][lL]/,
      /([0-9]+(\.[0-9]+)?|\.[0-9]+)([eE]-?[0-9]+)?/,
    )),

    string: $ => choice(
      $._single_quoted_string,
      $._double_quoted_string,
      $._long_string,
    ),

    _single_quoted_string: _ => token(seq("'", repeat(choice(/[^'\\]/, /\\(.|\n)/)), "'")),

    _double_quoted_string: $ => seq(
      '"',
      repeat(choice(
        $.string_content,
        $.escape_sequence,
        $.interpolation,
      )),
      token.immediate('"'),
    ),

    string_content: _ => choice(
      token.immediate(prec(1, /[^"\\#]+/)),
      token.immediate('#'),
    ),

    escape_sequence: _ => token.immediate(/\\(.|\n)/),

    interpolation: $ => seq(token.immediate('#{'), $._expression, '}'),

    comment: _ => token(seq('--', /[^\r\n]*/)),

    identifier: _ => NAME,
  },
});
