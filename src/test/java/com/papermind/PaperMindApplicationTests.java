package com.papermind;


import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Full-context smoke test. Disabled by default because it needs a running Postgres with the
 * pgvector extension and a valid OPENAI_API_KEY  Every other test
 * in this module is a plain unit test and runs with no infrastructure.
 */
@Disabled("Needs Postgres + pgvector and an OPENAI_API_KEY; run it manually")
@SpringBootTest
class PaperMindApplicationTests {

    @Test
    void contextLoads() {
    }
}
