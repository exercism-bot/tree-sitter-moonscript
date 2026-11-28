; Scopes

[
  (source_file)
  (block)
  (function_definition)
  (for_expression)
  (for_in_expression)
  (comprehension)
  (table_comprehension)
  (class_body)
] @local.scope

; Definitions

(assignment
  left: (variable_list
    (identifier) @local.definition))

(local_declaration
  names: (variable_list
    (identifier) @local.definition))

(import_statement
  (identifier) @local.definition)

(parameter
  (identifier) @local.definition)

(default_parameter
  name: (identifier) @local.definition)

(for_expression
  name: (identifier) @local.definition)

(for_clause
  name: (identifier) @local.definition)

(name_list
  (identifier) @local.definition)

(parameter
  (table
    (pair
      (shorthand_pair
        (identifier) @local.definition))))

(class_declaration
  name: (identifier) @local.definition)

; References

(identifier) @local.reference
