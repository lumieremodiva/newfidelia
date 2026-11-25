package services

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
	"unicode"
)

// EvaluateFormula calculates the numeric result of a dynamic math formula with variables.
// Variables format: {variable_name}
// Supports standard operators: +, -, *, /, (, ), and ternary conditional if available.
func EvaluateFormula(formula string, variables map[string]float64) (float64, error) {
	if strings.TrimSpace(formula) == "" {
		return 0, nil
	}

	// 1. Replace all {tag} with their corresponding float values
	processed := formula
	for k, v := range variables {
		tag := fmt.Sprintf("{%s}", k)
		// format float without trailing zeroes or in simple format
		valStr := strconv.FormatFloat(v, 'f', -1, 64)
		processed = strings.ReplaceAll(processed, tag, valStr)
	}

	// Check if any unreplaced {tags} remain
	if strings.Contains(processed, "{") && strings.Contains(processed, "}") {
		// Replace any remaining unknown tags with 0
		start := strings.Index(processed, "{")
		for start != -1 {
			end := strings.Index(processed[start:], "}")
			if end == -1 {
				break
			}
			tag := processed[start : start+end+1]
			processed = strings.ReplaceAll(processed, tag, "0")
			start = strings.Index(processed, "{")
		}
	}

	// 2. Parse and evaluate mathematical expression using Dijkstra's Shunting Yard.
	// Reject anything that is not part of the supported grammar: the tokenizer used to skip
	// unknown characters silently, so a typo such as "2 ^ 3" quietly paid a wrong amount.
	for _, r := range processed {
		if unicode.IsDigit(r) || r == '.' || r == ' ' || r == '\t' || r == '\n' || r == '\r' {
			continue
		}
		if strings.ContainsRune("+-*/()", r) {
			continue
		}
		return 0, fmt.Errorf("formula contains an unsupported character %q (allowed: digits, . + - * / ( ))", r)
	}

	return parseMathExpression(processed)
}

func parseMathExpression(expr string) (float64, error) {
	tokens := tokenize(expr)
	if len(tokens) == 0 {
		return 0, nil
	}

	// Shunting-yard algorithm to convert infix to postfix (RPN)
	var output []string
	var operators []string

	precedence := map[string]int{
		"+": 1,
		"-": 1,
		"*": 2,
		"/": 2,
	}

	for _, token := range tokens {
		if val, err := strconv.ParseFloat(token, 64); err == nil {
			_ = val
			output = append(output, token)
		} else if token == "(" {
			operators = append(operators, token)
		} else if token == ")" {
			for len(operators) > 0 && operators[len(operators)-1] != "(" {
				output = append(output, operators[len(operators)-1])
				operators = operators[:len(operators)-1]
			}
			if len(operators) > 0 && operators[len(operators)-1] == "(" {
				operators = operators[:len(operators)-1]
			}
		} else if _, isOp := precedence[token]; isOp {
			for len(operators) > 0 && precedence[operators[len(operators)-1]] >= precedence[token] {
				output = append(output, operators[len(operators)-1])
				operators = operators[:len(operators)-1]
			}
			operators = append(operators, token)
		}
	}

	for len(operators) > 0 {
		if operators[len(operators)-1] != "(" && operators[len(operators)-1] != ")" {
			output = append(output, operators[len(operators)-1])
		}
		operators = operators[:len(operators)-1]
	}

	// Evaluate RPN
	var stack []float64
	for _, token := range output {
		if val, err := strconv.ParseFloat(token, 64); err == nil {
			stack = append(stack, val)
		} else {
			if len(stack) < 2 {
				return 0, errors.New("invalid expression syntax")
			}
			b := stack[len(stack)-1]
			a := stack[len(stack)-2]
			stack = stack[:len(stack)-2]

			var res float64
			switch token {
			case "+":
				res = a + b
			case "-":
				res = a - b
			case "*":
				res = a * b
			case "/":
				if b == 0 {
					res = 0 // prevent divide by zero panic
				} else {
					res = a / b
				}
			}
			stack = append(stack, res)
		}
	}

	if len(stack) == 0 {
		return 0, nil
	}
	return stack[0], nil
}

func tokenize(expr string) []string {
	var tokens []string
	var current strings.Builder

	for i := 0; i < len(expr); i++ {
		r := rune(expr[i])
		if unicode.IsSpace(r) {
			if current.Len() > 0 {
				tokens = append(tokens, current.String())
				current.Reset()
			}
			continue
		}

		if unicode.IsDigit(r) || r == '.' {
			current.WriteRune(r)
		} else if r == '+' || r == '-' || r == '*' || r == '/' || r == '(' || r == ')' {
			if current.Len() > 0 {
				tokens = append(tokens, current.String())
				current.Reset()
			}
			tokens = append(tokens, string(r))
		}
	}

	if current.Len() > 0 {
		tokens = append(tokens, current.String())
	}

	return tokens
}
