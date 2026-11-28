; Keywords

[
  "if"
  "unless"
  "elseif"
  "else"
  "then"
  "switch"
  "when"
  "for"
  "in"
  "while"
  "do"
  "with"
  "class"
  "extends"
  "import"
  "from"
  "export"
  "local"
  "return"
  "using"
] @keyword

(break_statement) @keyword
(continue_statement) @keyword

[
  "and"
  "or"
  "not"
] @keyword.operator

; Operators

[
  "="
  "+"
  "-"
  "*"
  "/"
  "//"
  "%"
  "^"
  ".."
  "#"
  "~"
  "=="
  "!="
  "~="
  "<"
  ">"
  "<="
  ">="
  "&"
  "|"
  "<<"
  ">>"
  "+="
  "-="
  "*="
  "/="
  "%="
  "..="
  "->"
  "=>"
  "!"
] @operator

; Punctuation

[
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket

[
  ","
  "."
  "\\"
  ":"
] @punctuation.delimiter

(interpolation
  "#{" @punctuation.special
  "}" @punctuation.special)

; Functions

(call
  function: (identifier) @function.call)

(call
  function: (dot_index
    property: (property_identifier) @function.method.call))

(call
  function: (method_index
    method: (property_identifier) @function.method.call))

(assignment
  left: (variable_list
    (identifier) @function)
  right: (expression_list
    (function_definition)))

(pair
  key: (property_identifier) @function.method
  value: (function_definition))

; Classes

(class_declaration
  name: (identifier) @type)

(class_declaration
  superclass: (identifier) @type)

; Variables

(parameter
  (identifier) @variable.parameter)

(default_parameter
  name: (identifier) @variable.parameter)

(self) @variable.builtin

(self_field) @variable.member

(class_field) @variable.member

(property_identifier) @property

(identifier) @variable

; Literals

(string) @string

(escape_sequence) @string.escape

(number) @number

[
  (true)
  (false)
] @boolean

(nil) @constant.builtin

(vararg) @variable.builtin

(comment) @comment

(shebang) @keyword.directive
