package com.papermind.service;

import com.papermind.exception.DocumentProcessingException;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.reader.pdf.PagePdfDocumentReader;
import org.springframework.ai.reader.pdf.config.PdfDocumentReaderConfig;
import org.springframework.ai.reader.tika.TikaDocumentReader;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

@Service
public class DocumentParserService {

    private final static Logger log = LoggerFactory.getLogger(DocumentParserService.class);

    public List<Document> parse(MultipartFile file) {
        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "document";
        String contentType = file.getContentType() != null ? file.getContentType() : "";

        try {
            return parse(file.getBytes(), fileName, contentType);
        } catch (IOException e) {
            log.error("Failed to read file bytes {}", fileName, e);
            throw new DocumentProcessingException("Could not read uploaded file : " + fileName, e);
        }
    }

    /**
     * Parses from raw bytes so indexing can run after the HTTP request is gone
     * (the MultipartFile is not available on the background thread).
     */
    public List<Document> parse(byte[] bytes, String fileName, String contentType) {

        String name = fileName != null ? fileName : "document";
        String type = contentType != null ? contentType.toLowerCase() : "";

        log.info("Parsing document: {}, size: {} bytes, contentType: {}", name, bytes.length, type);

        try {
            Resource resource = new ByteArrayResource(bytes) {
                @Override
                public @Nullable String getFilename() {
                    return name;
                }
            };

            if (name.toLowerCase().endsWith(".pdf") || type.contains("pdf")) {
                return normalize(parsePdf(resource));
            }
            return normalize(parseGenericFile(resource));

        } catch (Exception e) {
            log.error("Error during document parsing: {}", name, e);
            throw new DocumentProcessingException("Failed to parse document content: " + name, e);
        }
    }

    /**
     * PDF extraction frequently returns text padded with huge runs of spaces (tables,
     * certificates, multi-column layouts). Left alone, a chunk is mostly whitespace: it
     * embeds badly, wastes tokens, and the model answers "I cannot find anything" even
     * though the chunk was retrieved. Normalising the text is the single cheapest
     * retrieval-quality win in the pipeline.
     */
    private List<Document> normalize(List<Document> documents) {

        List<Document> cleaned = new ArrayList<>(documents.size());
        int before = 0;
        int after = 0;

        for (Document document : documents) {
            String text = document.getText();
            if (text == null) {
                continue;
            }
            before += text.length();

            String normalized = text
                    .replace('\u00A0', ' ')
                    .replaceAll("[ \\t\\x0B\\f]{2,}", " ")
                    .replaceAll("(?m)^[ \\t]+", "")
                    .replaceAll("(?m)[ \\t]+$", "")
                    .replaceAll("\\r\\n", "\n")
                    .replaceAll("\\n{3,}", "\n\n")
                    .trim();

            //  a page that carries no text at all is not worth an embedding
            if (normalized.isBlank()) {
                continue;
            }

            after += normalized.length();
            cleaned.add(new Document(normalized, document.getMetadata()));
        }

        log.info("Normalized extracted text: {} -> {} chars across {} of {} pages",
                before, after, cleaned.size(), documents.size());

        return cleaned;
    }

    private List<Document> parsePdf(Resource resource) {

        PdfDocumentReaderConfig config = PdfDocumentReaderConfig.builder()
                .withPageBottomMargin(0)
                .withPageTopMargin(0)
                .build();

        PagePdfDocumentReader documentReader = new PagePdfDocumentReader(resource, config);
        return documentReader.read();
    }

    private List<Document> parseGenericFile(Resource resource) {
        TikaDocumentReader tikaDocumentReader= new TikaDocumentReader(resource);
        return tikaDocumentReader.read();
    }
}
