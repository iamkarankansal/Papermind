package com.papermind;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;

//  parsing + embedding runs off the request thread (see DocumentIngestionService)
@EnableAsync
@SpringBootApplication
public class PaperMindApplication {

	public static void main(String[] args) {
		SpringApplication.run(PaperMindApplication.class, args);
	}

}
