package com.example.dazuoye1.tool;

import com.example.dazuoye1.service.ToolService;
import java.util.*;

/**
 * 学习资源查询工具
 * 提供多学科学习路径、知识体系、练习建议等
 */
public class CourseQueryTool implements ToolService.Tool {

    @Override
    public String getName() { return "study_guide"; }

    @Override
    public String getDescription() {
        return "查询学习资源和指导，包括各学科知识体系、学习路径、练习建议、学习计划等。" +
               "支持编程、数学、算法、数据结构、系统设计、AI/ML 等多个方向。";
    }

    @Override
    public Map<String, Object> getParametersSchema() {
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("type", "object");
        Map<String, Object> props = new LinkedHashMap<>();
        props.put("topic", Map.of("type", "string",
                "description", "查询主题: programming(编程), math(数学), algorithm(算法), " +
                        "data_structure(数据结构), system_design(系统设计), ai_ml(AI/机器学习), " +
                        "study_plan(学习计划制定), learning_tips(学习方法), all(全部)"));
        props.put("subject", Map.of("type", "string",
                "description", "具体学科方向（如 java/python/linear_algebra/dp 等），可选"));
        schema.put("properties", props);
        schema.put("required", List.of("topic"));
        return schema;
    }

    @Override
    public String execute(Map<String, Object> arguments) {
        String topic = (String) arguments.getOrDefault("topic", "all");
        String subject = (String) arguments.getOrDefault("subject", "");

        return switch (topic) {
            case "programming" -> getProgrammingGuide(subject);
            case "math" -> getMathGuide(subject);
            case "algorithm" -> getAlgorithmGuide();
            case "data_structure" -> getDataStructureGuide();
            case "system_design" -> getSystemDesignGuide();
            case "ai_ml" -> getAIMLGuide();
            case "study_plan" -> getStudyPlanGuide(subject);
            case "learning_tips" -> getLearningTips();
            default -> getAllInfo();
        };
    }

    private String getProgrammingGuide(String subject) {
        if (subject == null || subject.isBlank()) {
            return """
                === 编程学习路径总览 ===

                1. 入门阶段
                   - 选择一门语言深入（Python/Java/JavaScript 均可）
                   - 掌握基本语法、控制流、函数、数据类型
                   - 完成小型项目（计算器、待办列表等）

                2. 进阶阶段
                   - 面向对象编程 / 函数式编程
                   - 数据结构与算法基础
                   - 版本控制（Git）、调试技巧
                   - 数据库基础（SQL）

                3. 工程化阶段
                   - Web 框架（Spring Boot / Django / Express）
                   - API 设计（REST / GraphQL）
                   - 测试（单元测试、集成测试）
                   - CI/CD、Docker 容器化

                4. 高级阶段
                   - 分布式系统、微服务架构
                   - 性能优化、系统设计
                   - 云原生（Kubernetes）
                   - 开源贡献、技术写作

                可指定 subject 获取具体语言的学习路径，如 subject=python
                """;
        }
        return switch (subject.toLowerCase()) {
            case "python" -> """
                === Python 学习路径 ===

                初级：语法基础 → 数据类型 → 函数 → 文件操作
                中级：面向对象 → 异常处理 → 装饰器 → 迭代器/生成器
                进阶：异步编程(asyncio) → 类型标注 → 性能优化
                方向：Web(Django/FastAPI) / 数据科学(Pandas/NumPy) / AI(PyTorch)
                推荐：官方教程 → 《流畅的Python》→ 实战项目
                """;
            case "java" -> """
                === Java 学习路径 ===

                初级：语法 → 面向对象 → 集合框架 → IO/NIO
                中级：多线程并发 → JVM 基础 → 反射/注解 → Lambda/Stream
                进阶：Spring 生态 → 微服务 → 性能调优 → JVM 调优
                推荐：《Java核心技术》→ 《Effective Java》→ Spring 实战
                """;
            case "javascript", "js", "typescript", "ts" -> """
                === JavaScript/TypeScript 学习路径 ===

                初级：ES6+ 语法 → DOM/BOM → 异步(Promise/async)
                中级：模块化 → Node.js 基础 → TypeScript
                进阶：前端框架(React/Vue) → 工程化(Webpack/Vite) → 性能优化
                推荐：MDN 文档 → 《你不知道的JavaScript》→ 框架官方文档
                """;
            default -> "支持的语言方向: python, java, javascript, typescript, go, rust, cpp";
        };
    }

    private String getMathGuide(String subject) {
        if (subject == null || subject.isBlank()) {
            return """
                === 数学学习路径 ===

                基础数学：
                - 高等数学（微积分）：极限、导数、积分、级数
                - 线性代数：矩阵、向量空间、特征值、SVD
                - 概率论与数理统计：分布、假设检验、贝叶斯

                进阶方向：
                - 离散数学：逻辑、图论、组合数学
                - 最优化：梯度下降、凸优化
                - 数值分析：数值方法、误差分析

                应用方向：
                - 机器学习数学基础
                - 密码学数学
                - 量化金融数学
                """;
        }
        return switch (subject.toLowerCase()) {
            case "linear_algebra", "线代" -> """
                === 线性代数学习指南 ===

                核心内容：向量与矩阵 → 线性方程组 → 行列式 → 特征值与特征向量 → 二次型
                进阶：SVD 分解 → 矩阵范数 → 张量
                应用：机器学习（PCA、推荐系统）、计算机图形学、量子计算
                推荐：《线性代数及其应用》→ MIT 18.06 (Gilbert Strang)
                """;
            case "calculus", "微积分", "高数" -> """
                === 微积分学习指南 ===

                核心内容：极限 → 导数 → 积分 → 级数 → 多元微积分
                进阶：微分方程 → 向量微积分 → 复分析
                应用：物理学、工程建模、机器学习（梯度优化）
                推荐：《微积分》（托马斯）→ MIT 18.01/18.02
                """;
            default -> "支持的数学方向: linear_algebra, calculus, probability, discrete_math";
        };
    }

    private String getAlgorithmGuide() {
        return """
            === 算法学习路径 ===

            1. 基础算法
               - 排序：冒泡、快排、归并、堆排序
               - 搜索：线性、二分、BFS、DFS
               - 递归与分治

            2. 核心算法
               - 动态规划（DP）：背包、最长子序列、区间DP
               - 贪心算法
               - 回溯法：全排列、N皇后、组合
               - 图算法：最短路径、最小生成树、拓扑排序

            3. 进阶
               - 字符串算法：KMP、Trie、后缀数组
               - 高级数据结构：并查集、线段树、树状数组
               - 计算几何
               - 数论算法

            练习平台：LeetCode → Codeforces → AtCoder
            推荐：《算法导论》→ 《算法》(Sedgewick)
            """;
    }

    private String getDataStructureGuide() {
        return """
            === 数据结构学习路径 ===

            线性结构：
            - 数组 / 动态数组
            - 链表（单链表 / 双链表）
            - 栈 / 队列 / 双端队列

            树形结构：
            - 二叉树 / 二叉搜索树 (BST)
            - 平衡树：AVL、红黑树
            - 堆（优先队列）
            - Trie（字典树）
            - B 树 / B+ 树

            散列结构：
            - 哈希表 / 哈希集合

            图结构：
            - 有向图 / 无向图
            - 邻接矩阵 / 邻接表

            高级结构：
            - 并查集
            - 线段树 / 树状数组
            - 跳表 (Skip List)
            - LRU Cache 实现

            推荐：《数据结构与算法分析》→ LeetCode 分类练习
            """;
    }

    private String getSystemDesignGuide() {
        return """
            === 系统设计学习路径 ===

            核心概念：
            - 负载均衡、缓存、CDN
            - 数据库：分库分表、读写分离、CAP 理论
            - 消息队列、异步处理
            - 微服务架构、API 网关

            经典问题：
            - 设计短链系统 (TinyURL)
            - 设计新闻 Feed 流
            - 设计即时通讯系统
            - 设计搜索引擎
            - 设计限流系统

            关键指标：
            - QPS / TPS / 延迟
            - 可用性 / 一致性
            - 水平扩展 / 垂直扩展

            推荐：《系统设计面试》(Alex Xu) → 高可用架构文章
            """;
    }

    private String getAIMLGuide() {
        return """
            === AI / 机器学习学习路径 ===

            数学基础：线性代数 → 概率统计 → 微积分 → 最优化

            机器学习：
            - 监督学习：线性回归、逻辑回归、SVM、决策树、随机森林
            - 无监督学习：K-Means、PCA、层次聚类
            - 评估指标：准确率、精确率、召回率、F1、AUC

            深度学习：
            - 神经网络基础 → 反向传播
            - CNN（卷积神经网络）→ 图像领域
            - RNN / LSTM / Transformer → 序列领域
            - 预训练模型：BERT、GPT 系列

            实战框架：
            - PyTorch / TensorFlow
            - Hugging Face Transformers
            - LangChain（LLM 应用开发）

            推荐：《机器学习》(周志华) → 《深度学习》(花书) → Andrew Ng 课程
            """;
    }

    private String getStudyPlanGuide(String subject) {
        return """
            === 学习计划制定指南 ===

            制定有效学习计划的步骤：

            1. 明确目标
               - 设定 SMART 目标（具体、可衡量、可达成、相关、有时限）
               - 例：3 个月内掌握 Python 基础并能独立开发 Web 应用

            2. 拆解任务
               - 将大目标分解为周/日级别的小任务
               - 每个任务应有明确的完成标准

            3. 时间规划
               - 每日固定学习时段（建议 1-2 小时专注学习）
               - 理论与实践时间比 3:7
               - 每周留 1 天复习与总结

            4. 费曼学习法
               - 学完一个概念后尝试向他人讲解
               - 讲不清楚的地方就是知识盲区

            5. 间隔重复
               - 使用 Anki 等工具进行记忆巩固
               - 1天 → 3天 → 7天 → 14天 → 30天

            6. 项目驱动
               - 以项目为载体综合运用所学
               - 从模仿开始，逐步加入个人设计

            可告诉 AI 你的目标和时间安排，它能帮你制定个性化计划。
            """;
    }

    private String getLearningTips() {
        return """
            === 高效学习方法 ===

            1. 主动学习
               - 带着问题去学习，而非被动接收
               - 边学边动手写代码/做笔记

            2. 费曼技巧
               - 用简单语言解释复杂概念
               - 能讲清楚 = 真正理解

            3. 间隔重复 (Spaced Repetition)
               - 利用遗忘曲线规律安排复习
               - 工具：Anki、Quizlet

            4. 番茄工作法
               - 25 分钟专注 + 5 分钟休息
               - 每 4 个番茄钟后长休息 15-30 分钟

            5. 输出倒逼输入
               - 写博客 / 做分享 / 参与开源
               - 教是最好的学

            6. 建立知识体系
               - 用思维导图串联知识点
               - 关注概念之间的联系而非孤立记忆

            7. 刻意练习
               - 在舒适区边缘训练
               - 针对薄弱点反复练习
               - 及时获取反馈

            8. 保持健康
               - 充足睡眠巩固记忆
               - 运动提升专注力
               - 避免长时间连续学习
            """;
    }

    private String getAllInfo() {
        return getProgrammingGuide("") + "\n" + getMathGuide("") + "\n" +
               getAlgorithmGuide() + "\n" + getSystemDesignGuide() + "\n" +
               getLearningTips();
    }
}
