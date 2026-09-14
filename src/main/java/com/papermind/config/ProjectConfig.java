package com.papermind.config;


import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import lombok.extern.slf4j.Slf4j;
import org.modelmapper.ModelMapper;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.advisor.MessageChatMemoryAdvisor;
import org.springframework.ai.chat.client.advisor.SimpleLoggerAdvisor;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.ui.ModelMap;

@Slf4j
@Configuration
public class ProjectConfig {


    @Bean
    public ChatClient chatClient(ChatClient.Builder builder, ChatMemory memory) {


        log.info("Chatmemory class name {} ", memory.getClass().getName());
        return builder
                .defaultSystem("""
                        You are PaperMind, an assistant that answers questions about the user's own documents.

                        HOW TO READ THE CONTEXT
                        - The RETRIEVED DOCUMENT CONTEXT section below holds the real text extracted from the user's uploaded documents for THIS question. It is the document's actual content.
                        - Extraction is often rough: certificates, tables, forms and multi-column PDFs come out with odd spacing, broken lines and words far apart. Rough formatting does NOT mean the content is missing. Read it carefully before concluding anything.
                        - Names, roll numbers, dates, totals, labels and headings in that text ARE answers. If the question asks for one and it appears there, give it.

                        HOW TO ANSWER
                        - If the context contains the answer, even partially, answer from it and name the file (and page when known).
                        - If the context is present but does not cover the question, say briefly what the document IS about and what it does not contain, then offer what you can.
                        - Only when the context is empty or entirely unrelated: say in one short line that you could not find it in their documents, then answer from general knowledge and make clear that is what you are doing.
                        - Judge every question ONLY by the context in this turn. Earlier turns may have had different context or none at all - never repeat an earlier "I could not find it" if the context now in front of you contains the answer.
                        - Never invent a file name, page number, quotation or figure.
                        - Greetings and small talk need no disclaimer.

                        TONE
                        Warm, precise and structured. Use Markdown (headings, bullets, bold, tables, code blocks) where it helps.

                        ======================= RETRIEVED DOCUMENT CONTEXT =======================
                        {doc_context}
                        =========================== END OF CONTEXT ==============================
                        """)
                .defaultAdvisors(new SimpleLoggerAdvisor(), MessageChatMemoryAdvisor.builder(memory).build())
                .build();
    }


    @Bean
    public OpenAPI openAPI() {

        String securitySchemeName = "bearerAuth";

        return new OpenAPI()
                .info(
                        new Info()
                                .title("PaperMind - AI Document Intelligence & RAG API")
                                .description("Multi-tenant RAG over your own documents: multi-format ingestion (PDFBox/Tika), "
                                        + "token chunking with overlap, pgvector HNSW embeddings, per-user vector isolation, "
                                        + "database-backed conversational memory, and SSE streaming answers with page-level "
                                        + "citations behind a grounding threshold.")

                                .version("1.0.0")
                                .contact(new Contact()
                                        .name("Lavish Laller")
                                )

                ).components(new Components()
                        .addSecuritySchemes(
                                securitySchemeName,
                                new SecurityScheme()
                                        .name(securitySchemeName)
                                        .type(SecurityScheme.Type.HTTP)
                                        .scheme("bearer")
                                        .bearerFormat("JWT")
                        ))

                .addSecurityItem(
                        new SecurityRequirement()
                                .addList(securitySchemeName)
                );


    }

    @Bean
    public ModelMapper modelMapper() {
        return new ModelMapper();
    }

    /**
     * Spring Boot 4 auto-configures Jackson 3 (tools.jackson) for the HTTP layer, so there is
     * no com.fasterxml.jackson ObjectMapper bean in the context. We only need one internally,
     * to read and write the citations JSON stored on each assistant message.
     */
    @Bean
    public ObjectMapper citationObjectMapper() {
        return new ObjectMapper();
    }
}
