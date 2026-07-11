package com.example.dazuoye1.tool;

import com.example.dazuoye1.service.ToolService;
import java.util.*;

/**
 * 代码分析工具
 * 支持 Java / Python / JavaScript / TypeScript / Go / C++ 等多语言
 * 检查常见问题、代码规范、安全隐患
 */
public class CodeAnalyzerTool implements ToolService.Tool {

    @Override
    public String getName() { return "code_analyzer"; }

    @Override
    public String getDescription() {
        return "分析代码片段，支持 Java/Python/JavaScript/TypeScript/Go/C++ 等多种语言，" +
               "检查语法错误、常见问题、代码规范和安全隐患，给出改进建议。";
    }

    @Override
    public Map<String, Object> getParametersSchema() {
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("type", "object");
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("code", Map.of("type", "string", "description", "待分析的代码片段"));
        props.put("language", Map.of("type", "string",
                "description", "编程语言(java/python/javascript/typescript/go/cpp)，默认自动检测"));
        schema.put("properties", props);
        schema.put("required", List.of("code"));
        return schema;
    }

    @Override
    public String execute(Map<String, Object> arguments) {
        String code = (String) arguments.getOrDefault("code", "");
        String language = (String) arguments.getOrDefault("language", "");

        if (code == null || code.isBlank()) {
            return "错误: 未提供代码内容。";
        }

        if (language == null || language.isBlank()) {
            language = detectLanguage(code);
        }

        List<String> issues = new ArrayList<>();
        List<String> warnings = new ArrayList<>();

        // 通用检查
        checkGeneral(code, issues, warnings);

        // 语言特定检查
        switch (language.toLowerCase()) {
            case "java" -> checkJava(code, issues, warnings);
            case "python", "py" -> checkPython(code, issues, warnings);
            case "javascript", "js", "typescript", "ts" -> checkJavaScript(code, issues, warnings);
            case "go", "golang" -> checkGo(code, issues, warnings);
            case "cpp", "c++", "c" -> checkCpp(code, issues, warnings);
        }

        int lines = code.split("\\n").length;

        StringBuilder result = new StringBuilder();
        result.append("=== 代码分析报告 ===\n");
        result.append("检测语言: ").append(language).append("\n");
        result.append("代码行数: ").append(lines).append("\n\n");

        if (!issues.isEmpty()) {
            result.append("## ⚠️ 发现的问题:\n");
            for (int i = 0; i < issues.size(); i++) {
                result.append(i + 1).append(". [严重] ").append(issues.get(i)).append("\n");
            }
            result.append("\n");
        }

        if (!warnings.isEmpty()) {
            result.append("## 💡 改进建议:\n");
            for (int i = 0; i < warnings.size(); i++) {
                result.append(i + 1).append(". [建议] ").append(warnings.get(i)).append("\n");
            }
            result.append("\n");
        }

        if (issues.isEmpty() && warnings.isEmpty()) {
            result.append("✅ 未发现明显的代码问题，代码结构良好！\n");
        }

        result.append("=== 分析完成 ===");
        return result.toString();
    }

    // ---------- 语言检测 ----------
    private String detectLanguage(String code) {
        if (code.contains("public class ") || code.contains("System.out.println")
                || code.contains("@Autowired") || code.contains("import java.")) {
            return "java";
        }
        if (code.contains("def ") || code.contains("print(") || code.contains("import numpy")
                || code.contains("self.") || code.contains("elif ")) {
            return "python";
        }
        if (code.contains("console.log") || code.contains("const ") || code.contains("let ")
                || code.contains("var ") || code.contains("=>")) {
            return "javascript";
        }
        if (code.contains("func ") || code.contains("package main")) {
            return "go";
        }
        if (code.contains("#include") || code.contains("std::") || code.contains("cout <<")) {
            return "cpp";
        }
        return "unknown";
    }

    // ---------- 通用检查 ----------
    private void checkGeneral(String code, List<String> issues, List<String> warnings) {
        String[] lines = code.split("\\n");

        // 硬编码密码/密钥
        if (code.matches("(?i).*(password|passwd|secret|api_?key|token)\\s*[:=]\\s*[\"'][^\"']+[\"']")) {
            issues.add("检测到硬编码的密码/密钥，应使用环境变量或配置管理");
        }

        // 空密码占位
        if (code.matches("(?i).*(password|passwd)\\s*[:=]\\s*[\"'][\"']")) {
            warnings.add("密码字段为空字符串，确认是否遗漏");
        }

        // TODO / FIXME
        long todoCount = Arrays.stream(lines)
                .filter(l -> l.matches("(?i).*(TODO|FIXME|HACK|XXX).*")).count();
        if (todoCount > 0) {
            warnings.add("代码中包含 " + todoCount + " 处 TODO/FIXME 标记，建议及时处理");
        }

        // 超长行
        for (int i = 0; i < lines.length; i++) {
            if (lines[i].length() > 120) {
                warnings.add("第 " + (i + 1) + " 行过长（" + lines[i].length() + " 字符），建议不超过 120 字符");
                break;
            }
        }

        // 空异常捕获
        if (code.matches("(?s).*catch\\s*\\([^)]*\\)\\s*\\{\\s*\\}.*")
                || code.contains("except:") && code.matches("(?s).*except[^:]*:\\s*(pass|\\n\\s*pass).*")) {
            issues.add("存在空的异常捕获块，应至少记录异常日志");
        }
    }

    // ---------- Java ----------
    private void checkJava(String code, List<String> issues, List<String> warnings) {
        if (code.contains("System.out.println") && !code.contains("import org.slf4j")) {
            warnings.add("建议使用 SLF4J 日志框架替代 System.out.println");
        }

        if (code.contains("catch (Exception e) {}") || code.contains("catch(Exception e){}")) {
            issues.add("空 catch 块 - 应至少记录异常日志");
        }

        if (code.contains("new Thread") && !code.contains("ExecutorService")) {
            warnings.add("直接创建 Thread - 建议使用线程池 ExecutorService");
        }

        if (!code.contains("@Override") && (code.contains("public String toString()")
                || code.contains("public boolean equals"))) {
            warnings.add("重写 Object 方法时建议添加 @Override 注解");
        }

        if ((code.contains("Connection") || code.contains("Statement") || code.contains("ResultSet"))
                && !code.contains("try (") && !code.contains("try-with-resources")) {
            issues.add("JDBC 资源未使用 try-with-resources - 可能导致资源泄漏");
        }

        if (code.contains("@Autowired") && code.contains("private") && !code.contains("@Autowired")) {
            // shouldn't reach here
        } else if (code.contains("@Autowired") && code.matches("(?s).*@Autowired\\s+private\\s+.*")) {
            warnings.add("字段注入（@Autowired on field）- 建议使用构造器注入");
        }

        if (code.contains("e.printStackTrace()")) {
            warnings.add("使用 e.printStackTrace() 输出错误 - 建议使用日志框架记录异常");
        }
    }

    // ---------- Python ----------
    private void checkPython(String code, List<String> issues, List<String> warnings) {
        if (code.matches("(?s).*except\\s*:.*") || code.contains("except:")) {
            issues.add("使用裸 except 捕获所有异常 - 应指定具体异常类型（如 except Exception）");
        }

        if (code.matches("(?s).*def\\s+\\w+\\([^)]*\\w+\\s*=\\s*\\[\\].*")) {
            warnings.add("使用可变默认参数（如 def f(x=[])）- 可能导致意外行为，建议用 None");
        }

        if (code.contains("global ") && !code.contains("__main__")) {
            warnings.add("使用 global 变量 - 建议通过参数传递或使用类封装状态");
        }

        if (code.contains("print(") && !code.contains("logging")) {
            warnings.add("使用 print 调试输出 - 建议使用 logging 模块");
        }

        if (code.contains("import *") || code.matches("from\\s+\\S+\\s+import\\s+\\*")) {
            warnings.add("使用 import * - 可能导致命名冲突，建议显式导入");
        }

        if (code.contains("eval(") || code.contains("exec(")) {
            issues.add("使用 eval/exec - 存在代码注入风险");
        }
    }

    // ---------- JavaScript / TypeScript ----------
    private void checkJavaScript(String code, List<String> issues, List<String> warnings) {
        if (code.contains("var ") && !code.contains("let ") && !code.contains("const ")) {
            warnings.add("使用 var 声明变量 - 建议使用 let 或 const（块级作用域）");
        }

        if (code.matches("(?s).*[^!=<>]==[^=].*") && !code.contains("===")) {
            warnings.add("使用 == 进行比较 - 建议使用 === 严格相等比较");
        }

        if (code.contains("console.log(")) {
            warnings.add("代码中包含 console.log - 生产环境建议移除或使用日志库");
        }

        if (code.contains("eval(")) {
            issues.add("使用 eval() - 存在代码注入风险");
        }

        if (code.contains("document.write(")) {
            issues.add("使用 document.write() - 存在 XSS 风险，建议使用 DOM API");
        }

        if (code.matches("(?s).*\\)\\s*\\{\\s*\\}\\s*")) {
            warnings.add("存在空函数体，确认是否遗漏实现");
        }
    }

    // ---------- Go ----------
    private void checkGo(String code, List<String> issues, List<String> warnings) {
        if (code.contains("fmt.Print") && !code.contains("log.")) {
            warnings.add("使用 fmt.Print 输出 - 建议使用 log 包进行日志记录");
        }

        if (code.contains("_ = err") || code.matches("(?s).*err\\s*:?=.\\s*\\n\\s*_\\s*=\\s*err.*")) {
            issues.add("忽略 error 返回值 - 应检查并处理错误");
        }

        if (code.contains("panic(") && !code.contains("recover(")) {
            warnings.add("使用 panic - 建议通过 error 返回值处理异常");
        }

        if (code.contains("interface{}") && !code.contains("any")) {
            warnings.add("使用 interface{} - Go 1.18+ 建议使用 any 别名");
        }
    }

    // ---------- C/C++ ----------
    private void checkCpp(String code, List<String> issues, List<String> warnings) {
        if (code.contains("gets(")) {
            issues.add("使用 gets() - 存在缓冲区溢出风险，应使用 fgets()");
        }

        if (code.contains("strcpy(") && !code.contains("strncpy(")) {
            warnings.add("使用 strcpy() - 存在缓冲区溢出风险，建议使用 strncpy 或 strlcpy");
        }

        if (code.contains("malloc(") && !code.contains("free(")) {
            issues.add("使用 malloc 分配内存但未 free - 可能导致内存泄漏");
        }

        if (code.contains("printf(") && !code.contains("#include <stdio.h>")) {
            warnings.add("使用 printf 但未包含 stdio.h");
        }

        if (code.contains("using namespace std;")) {
            warnings.add("使用 using namespace std - 建议在头文件中避免，防止命名污染");
        }
    }
}
