package com.example.dazuoye1.service;

import com.example.dazuoye1.knowledge.DocumentChunker;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class KnowledgeBaseService {
    private static final Logger log = LoggerFactory.getLogger(KnowledgeBaseService.class);

    private final List<Document> documents = new ArrayList<>();

    @PostConstruct
    public void init() {
        try {
            PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
            Resource[] resources = resolver.getResources("classpath:knowledge/*.txt");
            for (Resource resource : resources) {
                String filename = resource.getFilename();
                StringBuilder content = new StringBuilder();
                try (BufferedReader reader = new BufferedReader(
                        new InputStreamReader(resource.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        content.append(line).append("\n");
                    }
                }
                // Chunk the document
                List<String> chunks = DocumentChunker.chunk(content.toString(), 1000);
                for (int i = 0; i < chunks.size(); i++) {
                    documents.add(new Document(filename, i, chunks.get(i)));
                }
                log.info("[KB] Loaded {}: {} chunks", filename, chunks.size());
            }
            log.info("[KB] Total documents loaded: {} chunks", documents.size());
        } catch (Exception e) {
            log.warn("[KB] Failed to load knowledge documents: {}", e.getMessage());
        }
    }

    public List<String> search(String query) {
        if (query == null || query.isBlank() || documents.isEmpty()) {
            return Collections.emptyList();
        }

        // Simple TF-IDF-like scoring
        String[] queryTerms = tokenize(query);
        Map<Document, Double> scores = new HashMap<>();

        for (Document doc : documents) {
            double score = 0;
            String[] docTerms = tokenize(doc.content);
            for (String qt : queryTerms) {
                int tf = countOccurrences(docTerms, qt);
                if (tf > 0) {
                    // Simple TF score
                    score += tf * 1.0 / docTerms.length;
                }
            }
            if (score > 0) {
                scores.put(doc, score);
            }
        }

        // Return top 3 results
        return scores.entrySet().stream()
                .sorted(Map.Entry.<Document, Double>comparingByValue().reversed())
                .limit(3)
                .map(e -> "【来源: " + e.getKey().source + "】\n" + e.getKey().content)
                .collect(Collectors.toList());
    }

    private String[] tokenize(String text) {
        // Chinese & English tokenization
        return text.toLowerCase()
                .replaceAll("[^a-zA-Z0-9\\u4e00-\\u9fff]", " ")
                .split("\\s+");
    }

    private int countOccurrences(String[] tokens, String term) {
        int count = 0;
        for (String t : tokens) {
            // Chinese: exact match; English: term match
            if (t.equals(term) || (term.length() > 2 && t.contains(term))) {
                count++;
            }
        }
        return count;
    }

    static class Document {
        String source;
        int chunkIndex;
        String content;

        Document(String source, int chunkIndex, String content) {
            this.source = source;
            this.chunkIndex = chunkIndex;
            this.content = content;
        }
    }
}