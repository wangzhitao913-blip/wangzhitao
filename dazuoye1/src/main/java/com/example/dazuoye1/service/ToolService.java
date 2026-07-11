package com.example.dazuoye1.service;

import com.example.dazuoye1.model.ToolResult;
import com.example.dazuoye1.tool.CodeAnalyzerTool;
import com.example.dazuoye1.tool.CourseQueryTool;
import com.example.dazuoye1.tool.CalculatorTool;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class ToolService {
    private static final Logger log = LoggerFactory.getLogger(ToolService.class);

    private final ObjectMapper objectMapper;
    private final Map<String, Tool> tools = new LinkedHashMap<>();
    private final List<Map<String, Object>> toolDefinitions = new ArrayList<>();

    public ToolService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        registerTool(new CodeAnalyzerTool());
        registerTool(new CourseQueryTool());
        registerTool(new CalculatorTool());
    }

    private void registerTool(Tool tool) {
        tools.put(tool.getName(), tool);
        Map<String, Object> def = new LinkedHashMap<>();
        def.put("name", tool.getName());
        def.put("description", tool.getDescription());
        def.put("parameters", tool.getParametersSchema());
        toolDefinitions.add(def);
        log.info("[Tool] Registered: {}", tool.getName());
    }

    public List<Map<String, Object>> getToolDefinitions() {
        return toolDefinitions;
    }

    public ToolResult execute(String toolName, String arguments) {
        Tool tool = tools.get(toolName);
        if (tool == null) {
            log.warn("[Tool] Unknown tool: {}", toolName);
            return new ToolResult(toolName, "未知工具: " + toolName, false);
        }

        try {
            Map<String, Object> args = objectMapper.readValue(arguments, Map.class);
            log.info("[Tool] Executing {} with args: {}", toolName, args);
            String result = tool.execute(args);
            return new ToolResult(toolName, result, true);
        } catch (Exception e) {
            log.error("[Tool] Failed to execute {}: {}", toolName, e.getMessage());
            return new ToolResult(toolName, "工具执行失败: " + e.getMessage(), false);
        }
    }

    public interface Tool {
        String getName();
        String getDescription();
        Map<String, Object> getParametersSchema();
        String execute(Map<String, Object> arguments);
    }
}