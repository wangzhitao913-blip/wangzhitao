package com.example.dazuoye1.tool;

import com.example.dazuoye1.service.ToolService;
import java.util.*;

/**
 * 计算器工具
 * 支持：四则运算、括号、幂运算(^)、负数、常用函数(sqrt/sin/cos/tan/log/ln/abs)
 */
public class CalculatorTool implements ToolService.Tool {

    @Override
    public String getName() { return "calculator"; }

    @Override
    public String getDescription() {
        return "执行数学计算，支持四则运算、括号、幂运算(^)和常用数学函数(sqrt/sin/cos/tan/log/ln/abs/PI/E)。" +
               "可通过 operation 指定运算类型，或直接用 expression 传入完整表达式。";
    }

    @Override
    public Map<String, Object> getParametersSchema() {
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("type", "object");
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("expression", Map.of("type", "string",
                "description", "数学表达式，如 2+3*4、(1+2)^3、sqrt(16)、sin(3.14)、log(100)"));
        props.put("operation", Map.of("type", "string",
                "description", "操作类型: evaluate(计算表达式), add, subtract, multiply, divide, power, sqrt, max, min"));
        props.put("a", Map.of("type", "number", "description", "操作数 a"));
        props.put("b", Map.of("type", "number", "description", "操作数 b（二元运算时使用）"));
        schema.put("properties", props);
        schema.put("required", List.of("operation"));
        return schema;
    }

    @Override
    public String execute(Map<String, Object> arguments) {
        String operation = (String) arguments.getOrDefault("operation", "evaluate");

        try {
            return switch (operation) {
                case "add" -> {
                    double a = toDouble(arguments.get("a"));
                    double b = toDouble(arguments.get("b"));
                    yield String.format("%.4f + %.4f = %.4f", a, b, a + b);
                }
                case "subtract" -> {
                    double a = toDouble(arguments.get("a"));
                    double b = toDouble(arguments.get("b"));
                    yield String.format("%.4f - %.4f = %.4f", a, b, a - b);
                }
                case "multiply" -> {
                    double a = toDouble(arguments.get("a"));
                    double b = toDouble(arguments.get("b"));
                    yield String.format("%.4f × %.4f = %.4f", a, b, a * b);
                }
                case "divide" -> {
                    double a = toDouble(arguments.get("a"));
                    double b = toDouble(arguments.get("b"));
                    if (b == 0) yield "错误: 除数不能为零";
                    yield String.format("%.4f ÷ %.4f = %.4f", a, b, a / b);
                }
                case "power" -> {
                    double a = toDouble(arguments.get("a"));
                    double b = toDouble(arguments.get("b"));
                    yield String.format("%.4f ^ %.4f = %.4f", a, b, Math.pow(a, b));
                }
                case "sqrt" -> {
                    double a = toDouble(arguments.get("a"));
                    if (a < 0) yield "错误: 不能对负数求平方根";
                    yield String.format("sqrt(%.4f) = %.4f", a, Math.sqrt(a));
                }
                case "max" -> {
                    double a = toDouble(arguments.get("a"));
                    double b = toDouble(arguments.get("b"));
                    yield String.format("max(%.4f, %.4f) = %.4f", a, b, Math.max(a, b));
                }
                case "min" -> {
                    double a = toDouble(arguments.get("a"));
                    double b = toDouble(arguments.get("b"));
                    yield String.format("min(%.4f, %.4f) = %.4f", a, b, Math.min(a, b));
                }
                case "evaluate" -> {
                    String expr = (String) arguments.getOrDefault("expression", "");
                    if (expr == null || expr.isBlank()) yield "错误: 未提供表达式";
                    double result = new ExprEvaluator(expr).parse();
                    yield String.format("%s = %s", expr, formatNumber(result));
                }
                default -> "不支持的操作: " + operation +
                        "。支持: evaluate, add, subtract, multiply, divide, power, sqrt, max, min";
            };
        } catch (ArithmeticException e) {
            return "计算错误: " + e.getMessage();
        } catch (Exception e) {
            return "计算错误: " + e.getMessage();
        }
    }

    private double toDouble(Object val) {
        if (val instanceof Number n) return n.doubleValue();
        if (val instanceof String s && !s.isBlank()) return Double.parseDouble(s.trim());
        return 0;
    }

    private String formatNumber(double val) {
        if (val == Math.floor(val) && !Double.isInfinite(val)) {
            return String.valueOf((long) val);
        }
        return String.format("%.4f", val);
    }

    // ================================================================
    // 递归下降表达式解析器
    // 文法:
    //   expr   := term (('+' | '-') term)*
    //   term   := factor (('*' | '/' | '%') factor)*
    //   factor := power ('^' factor)?            // 右结合
    //   power  := number | '(' expr ')' | func '(' expr ')' | ('+'|'-') power
    // ================================================================
    static class ExprEvaluator {
        private final String input;
        private int pos = 0;

        ExprEvaluator(String expr) {
            // 归一化：移除空白，将 × ÷ − 等常见符号统一
            this.input = expr
                    .replaceAll("\\s+", "")
                    .replace("×", "*")
                    .replace("÷", "/")
                    .replace("−", "-")
                    .replace("π", String.valueOf(Math.PI))
                    .replace("（", "(")
                    .replace("）", ")");
        }

        double parse() {
            double result = parseExpr();
            if (pos < input.length()) {
                throw new ArithmeticException("无法解析的字符: '" + input.charAt(pos) + "' 位于位置 " + pos);
            }
            return result;
        }

        private double parseExpr() {
            double result = parseTerm();
            while (pos < input.length()) {
                char c = input.charAt(pos);
                if (c == '+') { pos++; result += parseTerm(); }
                else if (c == '-') { pos++; result -= parseTerm(); }
                else break;
            }
            return result;
        }

        private double parseTerm() {
            double result = parseFactor();
            while (pos < input.length()) {
                char c = input.charAt(pos);
                if (c == '*') { pos++; result *= parseFactor(); }
                else if (c == '/') {
                    pos++;
                    double divisor = parseFactor();
                    if (divisor == 0) throw new ArithmeticException("除数不能为零");
                    result /= divisor;
                }
                else if (c == '%') {
                    pos++;
                    double divisor = parseFactor();
                    if (divisor == 0) throw new ArithmeticException("取模运算的除数不能为零");
                    result %= divisor;
                }
                else break;
            }
            return result;
        }

        // factor := power ('^' factor)?   右结合
        private double parseFactor() {
            double base = parsePower();
            if (pos < input.length() && input.charAt(pos) == '^') {
                pos++;
                double exponent = parseFactor();
                return Math.pow(base, exponent);
            }
            return base;
        }

        // power := number | '(' expr ')' | func '(' expr ')' | ('+'|'-') power
        private double parsePower() {
            // 一元正负号
            if (pos < input.length() && input.charAt(pos) == '-') {
                pos++;
                return -parsePower();
            }
            if (pos < input.length() && input.charAt(pos) == '+') {
                pos++;
                return parsePower();
            }

            // 括号
            if (pos < input.length() && input.charAt(pos) == '(') {
                pos++; // skip '('
                double result = parseExpr();
                expect(')');
                return result;
            }

            // 函数或常量（字母开头）
            if (pos < input.length() && Character.isLetter(input.charAt(pos))) {
                String name = readIdentifier();

                // 常量
                switch (name.toLowerCase()) {
                    case "pi": case "π": return Math.PI;
                    case "e": return Math.E;
                }

                // 函数调用
                if (pos < input.length() && input.charAt(pos) == '(') {
                    pos++; // skip '('
                    double arg = parseExpr();
                    expect(')');
                    return applyFunction(name, arg);
                }

                throw new ArithmeticException("未知标识符: " + name);
            }

            // 数字
            return readNumber();
        }

        private double applyFunction(String name, double arg) {
            switch (name.toLowerCase()) {
                case "sqrt": case "√":
                    if (arg < 0) throw new ArithmeticException("不能对负数求平方根");
                    return Math.sqrt(arg);
                case "sin": return Math.sin(arg);
                case "cos": return Math.cos(arg);
                case "tan": return Math.tan(arg);
                case "asin": return Math.asin(arg);
                case "acos": return Math.acos(arg);
                case "atan": return Math.atan(arg);
                case "abs": return Math.abs(arg);
                case "log": return Math.log10(arg);
                case "ln": return Math.log(arg);
                case "exp": return Math.exp(arg);
                case "ceil": return Math.ceil(arg);
                case "floor": return Math.floor(arg);
                case "round": return Math.round(arg);
                default: throw new ArithmeticException("未知函数: " + name);
            }
        }

        private String readIdentifier() {
            int start = pos;
            while (pos < input.length() && Character.isLetterOrDigit(input.charAt(pos))) {
                pos++;
            }
            return input.substring(start, pos);
        }

        private double readNumber() {
            int start = pos;
            while (pos < input.length() &&
                    (Character.isDigit(input.charAt(pos)) || input.charAt(pos) == '.')) {
                pos++;
            }
            if (start == pos) {
                throw new ArithmeticException("期望数字但遇到: '" +
                        (pos < input.length() ? input.charAt(pos) : "结束") + "'");
            }
            return Double.parseDouble(input.substring(start, pos));
        }

        private void expect(char c) {
            if (pos >= input.length() || input.charAt(pos) != c) {
                throw new ArithmeticException("期望 '" + c + "' 但遇到: '" +
                        (pos < input.length() ? input.charAt(pos) : "结束") + "'");
            }
            pos++;
        }
    }
}
