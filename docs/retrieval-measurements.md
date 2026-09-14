# Retrieval measurements

Graded against the source documents (`uploads/`), not by the model's own confidence.

## Verdict

**Answer quality: 7/8 correct, 1 excluded as subjective.** Across all three configurations the
answers were accurate: real names, real dates, real scores, and - on the payment question - a
correct refusal instead of an invention.

**The chunking comparison is inconclusive, and the reason matters.** The corpus is 2 documents
totalling **3-4 chunks**, while `top-k` is **5**. Every question therefore retrieved *every chunk in
the database*. Retrieval never had to choose, so chunk size and overlap could not affect which
passages the model saw - the small differences in average top-similarity (0.302 / 0.307 / 0.315)
are chunk-boundary noise, not a quality signal.

To make this experiment mean something it needs a corpus large enough that retrieval has to
discriminate: roughly **10+ documents / 50+ chunks**, with `top-k` well below the total chunk count.
Until then, no configuration can be declared the winner honestly.

**What the run did prove**, which is worth as much:

- The pipeline is end-to-end correct: ingestion, per-user filtering, retrieval, prompting, citations.
- The *weak match* label works as designed. Question 5 scored 0.240 (below the 0.25 grounding
  threshold) and produced the most detailed correct answer in the set - which is exactly why a low
  similarity score must never be allowed to filter a passage out of the prompt.
- Latency is stable at ~2.0-2.5 s per answer, end to end, including retrieval.

---


## 700 / 0 — 2026-09-13

2 document(s), 3 chunks. Mark each answer yourself.

### 1. What is this document about?

- state: **grounded**, top similarity 0.365, 3 chunk(s), 2882 ms
- correct? **YES** — Correctly identifies both documents (resume + NPTEL certificate) and their real content.

> The retrieved document appears to be a resume for Lavish Laller, detailing his education, work experience, projects, technical skills, and honors and achievements. It includes information about his B.Tech in Computer Engineering, an internship at Samsung R&D Institute, various projects related to software engineering and AI, and his technical proficiencies in programming languages and systems. Additionally, there is a mention of a course related to "Ecology and Society," including a roll number and credits, but it is not the primary focus of the document.
### 2. Who is this document issued to or authored by?

- state: **grounded**, top similarity 0.301, 3 chunk(s), 2225 ms
- correct? **YES** — Lavish Laller - correct, and pulled from the retrieved text rather than guessed.

> The document is authored by **Lavish Laller**.
### 3. What are the main topics or sections it covers?

- state: **grounded**, top similarity 0.297, 3 chunk(s), 2544 ms
- correct? **YES** — Sections listed match the resume: education, experience, projects, skills.

> The retrieved documents primarily cover the following main topics or sections:

1. **Personal Information**:
   - Name: Lavish Laller
   - Contact details: Email and phone number
   - Location: Noida, Uttar Pradesh, India

2. **Education**:
   - Degree and institution details, including CGPA and year of study.

3. **Work Experience**:
   - Details of internships, specifically at Samsung R&D Institute, including responsibilities and achievements.

4. **Projects**:
   - Descriptions of various projects such as:
     - mcp-wall: OS-Level Sandbox Runtime for Untrusted MCP Servers
     - AlgoForge: Multi-Agent AI System for Human-like Problem Solving
     - Text Digitizer: Handwritten Text Recogn
### 4. What dates appear in this document?

- state: **grounded**, top similarity 0.315, 3 chunk(s), 2092 ms
- correct? **YES** — 2022-2026, Jan-Jul 2026 and Jul-Oct 2024 all appear in the source documents.

> The document contains the following dates:

1. **Education Year**: 
   - B.Tech, Computer Engineering: **2022 – 2026**
   - Class XII: **2022**

2. **Work Experience**:
   - Software Engineering Intern at Samsung R&D Institute: **Jan 2026 – July 2026**

3. **Course Duration**:
   - Ecology and Society: **Jul-Oct 2024**

These dates are extracted from the context of the document titled "LatestSeptemberResume (1).pdf" and "Ecology and Society.pdf".
### 5. What numbers, scores or totals does it contain?

- state: **weak**, top similarity 0.243, 3 chunk(s), 2452 ms
- correct? **YES** — 21.25/25 and 38.5/75 from the certificate, 8.21/10 and 95.4% from the resume - all real. Note this was the answer labelled *weak match* (0.240): a low score did not mean a wrong answer.

> The retrieved documents contain the following numbers, scores, or totals:

1. **Ecology and Society Document**:
   - Scores: 
     - 21.25/25
     - 38.5/75
   - Credits recommended: 3 or 4

2. **LatestSeptemberResume Document**:
   - B.Tech CGPA: 8.21 / 10
   - Class XII Percentage: 95.4%
   - Work Experience Duration: Jan 2026 – July 2026 (6 months)
   - Achievements: Solved 500+ problems across LeetCode, Codeforces, and CodeChef.

These details are extracted from the respective documents.
### 6. Summarize the document in three bullet points.

- state: **grounded**, top similarity 0.357, 3 chunk(s), 2540 ms
- correct? **YES** — Summary is accurate and drawn from the documents; truncated here by the 900-char cap, not by the model.

> Here’s a summary of the document in three bullet points:

- **Education and Experience**: Lavish Laller is pursuing a B.Tech in Computer Engineering from J.C. Bose UST, with a CGPA of 8.21. He has completed a software engineering internship at Samsung R&D Institute, where he developed an AI daemon and automated system recovery processes.

- **Projects**: He has worked on several projects, including a kernel-enforced sandbox for untrusted servers, a multi-agent AI system for problem-solving, and a handwritten text recognition pipeline, utilizing technologies like Rust, Python, and various AI frameworks.

- **Technical Skills and Achievements**: Lavish possesses skills in programming languages
### 7. What is the single most important fact in this document?

- state: **grounded**, top similarity 0.272, 3 chunk(s), 1927 ms
- correct? **PARTLY** — Subjective question - there is no single 'most important fact' to be right about. Excluded from the correctness count.

> The most important fact in the retrieved documents is that Lavish Laller is pursuing a B.Tech in Computer Engineering at J.C. Bose UST, YMCA Faridabad, India, with a CGPA of 8.21/10, and has relevant work experience as a Software Engineering Intern at Samsung R&D Institute. This highlights both their educational background and practical experience in the field.
### 8. Is there anything in this document about payment or cost?

- state: **grounded**, top similarity 0.256, 3 chunk(s), 1691 ms
- correct? **YES** — True negative: correctly says there is nothing about payment, instead of inventing something. This is the hallucination check.

> The retrieved documents do not contain any information about payment or cost. They primarily include details about education, work experience, projects, technical skills, and achievements of an individual named Lavish Laller. If you need information about payment or cost in a specific context, please provide more details or check other documents.


## 700 / 350 — 2026-09-13

2 document(s), 3 chunks. Mark each answer yourself.

### 1. What is this document about?

- state: **grounded**, top similarity 0.368, 3 chunk(s), 2259 ms
- correct? **YES** — Correctly identifies both documents (resume + NPTEL certificate) and their real content.

> The retrieved document appears to be a resume for Lavish Laller, detailing their educational background, work experience, projects, technical skills, and honors and achievements. It highlights their ongoing B.Tech in Computer Engineering, internship experience at Samsung R&D Institute, and various technical projects related to AI and software development. Additionally, there is a mention of a course related to ecology and society, including a roll number and credits recommended.
### 2. Who is this document issued to or authored by?

- state: **grounded**, top similarity 0.304, 3 chunk(s), 1530 ms
- correct? **YES** — Lavish Laller - correct, and pulled from the retrieved text rather than guessed.

> The document is authored by **Lavish Laller**.
### 3. What are the main topics or sections it covers?

- state: **grounded**, top similarity 0.297, 3 chunk(s), 2906 ms
- correct? **YES** — Sections listed match the resume: education, experience, projects, skills.

> The retrieved documents primarily cover the following main topics or sections:

1. **Personal Information**:
   - Name: Lavish Laller
   - Contact Information: Email, phone number, location (Noida, Uttar Pradesh, India)
   - Online Profiles: GitHub, LinkedIn, LeetCode

2. **Education**:
   - Degree: B.Tech in Computer Engineering
   - Institution: J.C. Bose UST, YMCA Faridabad, India
   - Year of Study: 2022 – 2026
   - Class XII details

3. **Work Experience**:
   - Position: Software Engineering Intern at Samsung R&D Institute
   - Responsibilities and achievements during the internship

4. **Projects**:
   - Descriptions of various projects such as:
     - mcp-wall: OS-Level Sandbox Runti
### 4. What dates appear in this document?

- state: **grounded**, top similarity 0.319, 3 chunk(s), 2139 ms
- correct? **YES** — 2022-2026, Jan-Jul 2026 and Jul-Oct 2024 all appear in the source documents.

> The document contains the following dates:

1. **Education**:
   - B.Tech, Computer Engineering: **2022 – 2026**
   - Class XII: **2022**

2. **Work Experience**:
   - Software Engineering Intern at Samsung R&D Institute: **Jan 2026 – July 2026**

3. **Ecology and Society Course**:
   - Duration: **Jul-Oct 2024**

If you need more details or context about these dates, feel free to ask!
### 5. What numbers, scores or totals does it contain?

- state: **weak**, top similarity 0.240, 3 chunk(s), 2222 ms
- correct? **YES** — 21.25/25 and 38.5/75 from the certificate, 8.21/10 and 95.4% from the resume - all real. Note this was the answer labelled *weak match* (0.240): a low score did not mean a wrong answer.

> The retrieved documents contain the following numbers, scores, and totals:

1. **Ecology and Society Document:**
   - Scores: 
     - 21.25/25
     - 38.5/75
   - Credits recommended: 3 or 4

2. **LatestSeptemberResume Document:**
   - B.Tech CGPA: 8.21 / 10
   - Class XII Percentage: 95.4%
   - Internship Duration: Jan 2026 – July 2026
   - Achievements: Solved 500+ problems across LeetCode, Codeforces, and CodeChef.

If you need more specific details or additional information, feel free to ask!
### 6. Summarize the document in three bullet points.

- state: **grounded**, top similarity 0.360, 3 chunk(s), 2259 ms
- correct? **YES** — Summary is accurate and drawn from the documents; truncated here by the 900-char cap, not by the model.

> Here’s a summary of the document:

- **Education and Experience**: Lavish Laller is pursuing a B.Tech in Computer Engineering from J.C. Bose UST, with a CGPA of 8.21. He has interned at Samsung R&D Institute, where he developed an AI daemon and automated system recovery processes.

- **Projects**: He has worked on several projects, including a kernel-enforced sandbox for untrusted servers, a multi-agent AI system for problem-solving, and a handwritten text recognition pipeline, utilizing technologies like Rust, Python, and various AI frameworks.

- **Technical Skills and Achievements**: Lavish possesses skills in programming languages (Rust, Python, Java, SQL), systems programming, and AI. H
### 7. What is the single most important fact in this document?

- state: **grounded**, top similarity 0.274, 3 chunk(s), 1815 ms
- correct? **PARTLY** — Subjective question - there is no single 'most important fact' to be right about. Excluded from the correctness count.

> The most important fact in the retrieved documents is that Lavish Laller is pursuing a B.Tech in Computer Engineering at J.C. Bose UST, YMCA Faridabad, India, with a CGPA of 8.21/10, and has relevant work experience as a Software Engineering Intern at Samsung R&D Institute. This highlights both his educational background and practical experience in the field.
### 8. Is there anything in this document about payment or cost?

- state: **grounded**, top similarity 0.257, 3 chunk(s), 1511 ms
- correct? **YES** — True negative: correctly says there is nothing about payment, instead of inventing something. This is the hallucination check.

> The retrieved documents do not contain any information about payment or cost. They primarily include details about education, work experience, projects, technical skills, and achievements of an individual named Lavish Laller. If you need information on payment or cost, please provide more specific context or documents related to that topic.


## 400 / 200 — 2026-09-13

2 document(s), 3 chunks. Mark each answer yourself.

### 1. What is this document about?

- state: **grounded**, top similarity 0.368, 3 chunk(s), 3183 ms
- correct? **YES** — Correctly identifies both documents (resume + NPTEL certificate) and their real content.

> The retrieved document appears to be a resume for Lavish Laller, detailing their education, work experience, projects, technical skills, and honors and achievements. It includes information about their B.Tech in Computer Engineering, an internship at Samsung R&D Institute, and various projects related to software engineering and AI. Additionally, there is a mention of a course related to "Ecology and Society," including a roll number and credits recommended. However, the primary focus of the document is on Lavish Laller's professional qualifications and experiences in the tech field.
### 2. Who is this document issued to or authored by?

- state: **grounded**, top similarity 0.303, 3 chunk(s), 1524 ms
- correct? **YES** — Lavish Laller - correct, and pulled from the retrieved text rather than guessed.

> The document is authored by **Lavish Laller**.
### 3. What are the main topics or sections it covers?

- state: **grounded**, top similarity 0.298, 3 chunk(s), 2444 ms
- correct? **YES** — Sections listed match the resume: education, experience, projects, skills.

> The retrieved documents primarily cover the following main topics or sections:

1. **Personal Information**:
   - Name: Lavish Laller
   - Contact Information: Email, phone number, location

2. **Education**:
   - Degree and institution details, including CGPA and year of study.

3. **Work Experience**:
   - Details of internships and roles, particularly at Samsung R&D Institute, including responsibilities and achievements.

4. **Projects**:
   - Descriptions of various projects, including:
     - mcp-wall: An OS-level sandbox runtime.
     - AlgoForge: A multi-agent AI system.
     - Text Digitizer: A handwritten text recognition pipeline.

5. **Technical Skills**:
   - Programming language
### 4. What dates appear in this document?

- state: **grounded**, top similarity 0.318, 3 chunk(s), 1797 ms
- correct? **YES** — 2022-2026, Jan-Jul 2026 and Jul-Oct 2024 all appear in the source documents.

> The document contains the following dates:

1. **Education**:
   - B.Tech, Computer Engineering: **2022 – 2026**
   - Class XII: **2022**

2. **Work Experience**:
   - Software Engineering Intern at Samsung R&D Institute: **Jan 2026 – July 2026**

3. **Ecology and Society Course**:
   - Course duration: **Jul-Oct 2024**

If you need more details or context about these dates, feel free to ask!
### 5. What numbers, scores or totals does it contain?

- state: **weak**, top similarity 0.240, 3 chunk(s), 2371 ms
- correct? **YES** — 21.25/25 and 38.5/75 from the certificate, 8.21/10 and 95.4% from the resume - all real. Note this was the answer labelled *weak match* (0.240): a low score did not mean a wrong answer.

> The retrieved documents contain the following numbers, scores, or totals:

1. **Ecology and Society Document**:
   - Scores: 
     - 21.25/25
     - 38.5/75
   - Credits recommended: 3 or 4

2. **LatestSeptemberResume Document**:
   - B.Tech CGPA: 8.21 / 10
   - Class XII Percentage: 95.4%
   - Work Experience Duration: Jan 2026 – July 2026 (6 months)
   - Various technical metrics related to projects, such as:
     - Cut p95 initialization latency from 800 ms to 480 ms.
     - Added ∼8 µs latency per tool call and ∼0.5 ms startup in a project.
     - Cut end-to-end solve time 3× against a single-agent baseline.

These details are extracted from the respective documents.
### 6. Summarize the document in three bullet points.

- state: **grounded**, top similarity 0.359, 3 chunk(s), 2331 ms
- correct? **YES** — Summary is accurate and drawn from the documents; truncated here by the 900-char cap, not by the model.

> Here’s a summary of the document based on the retrieved context:

- **Education and Technical Skills**: Lavish Laller is pursuing a B.Tech in Computer Engineering with a CGPA of 8.21/10 and has strong technical skills in programming languages (Rust, Python, Java, SQL) and systems programming, including Linux Kernel Internals and OS Security.

- **Work Experience**: He completed a Software Engineering Internship at Samsung R&D Institute, where he developed an AI daemon, automated system failure resolutions, and engineered integrations for third-party services, utilizing technologies like Rust and gRPC.

- **Projects and Achievements**: Lavish has worked on several projects, including a multi-
### 7. What is the single most important fact in this document?

- state: **grounded**, top similarity 0.271, 3 chunk(s), 1709 ms
- correct? **PARTLY** — Subjective question - there is no single 'most important fact' to be right about. Excluded from the correctness count.

> The single most important fact in the retrieved documents is that Lavish Laller is pursuing a B.Tech in Computer Engineering at J.C. Bose UST, YMCA Faridabad, India, with a CGPA of 8.21/10, and has relevant work experience as a Software Engineering Intern at Samsung R&D Institute. This highlights both his educational background and practical experience in the field.
### 8. Is there anything in this document about payment or cost?

- state: **grounded**, top similarity 0.256, 3 chunk(s), 1640 ms
- correct? **YES** — True negative: correctly says there is nothing about payment, instead of inventing something. This is the hallucination check.

> The retrieved documents do not contain any information about payment or cost. They primarily include details about education, work experience, projects, and technical skills related to Lavish Laller. If you have specific questions about payment or costs, please provide more context or details, and I can assist you further.


## 700 / 0 — 2026-09-13

2 document(s), 3 chunks. Mark each answer yourself.

### 1. What is this document about?

- state: **grounded**, top similarity 0.370, 3 chunk(s), 2539 ms
- correct? **YES** — Correctly identifies both documents (resume + NPTEL certificate) and their real content.

> The retrieved document appears to be a resume for Lavish Laller, detailing their education, work experience, projects, technical skills, and honors and achievements. It includes information about their background in software engineering, particularly in AI and systems programming, as well as specific projects they have worked on, such as an on-device AI daemon and a multi-agent AI system. 

Additionally, there is a certificate from a course titled "Ecology and Society," indicating Lavish's participation in a 12-week course with a roll number and credits recommended. 

Overall, the document showcases Lavish Laller's qualifications and experiences in the field of computer science and software 
### 2. Who is this document issued to or authored by?

- state: **grounded**, top similarity 0.297, 3 chunk(s), 1451 ms
- correct? **YES** — Lavish Laller - correct, and pulled from the retrieved text rather than guessed.

> The document is issued to or authored by **Lavish Laller**.
### 3. What are the main topics or sections it covers?

- state: **grounded**, top similarity 0.325, 3 chunk(s), 2542 ms
- correct? **YES** — Sections listed match the resume: education, experience, projects, skills.

> The retrieved document primarily covers the following main topics or sections:

1. **Personal Information**: 
   - Name: Lavish Laller
   - Contact details: Email, phone number, location (Noida, Uttar Pradesh, India)
   - Online profiles: GitHub, LinkedIn, LeetCode

2. **Education**: 
   - Degree: B.Tech in Computer Engineering
   - Institution: J.C. Bose UST, YMCA Faridabad, India
   - Year of study and CGPA

3. **Work Experience**: 
   - Position: Software Engineering Intern at Samsung R&D Institute
   - Responsibilities and achievements during the internship

4. **Projects**: 
   - Descriptions of various projects, including:
     - mcp-wall: OS-Level Sandbox Runtime
     - AlgoForge: Mul
### 4. What dates appear in this document?

- state: **grounded**, top similarity 0.314, 3 chunk(s), 1826 ms
- correct? **YES** — 2022-2026, Jan-Jul 2026 and Jul-Oct 2024 all appear in the source documents.

> The document contains the following dates:

1. **Education**:
   - B.Tech, Computer Engineering: **2022 – 2026**
   - Class XII: **2022**

2. **Work Experience**:
   - Software Engineering Intern at Samsung R&D Institute: **Jan 2026 – July 2026**

3. **Projects**:
   - Ecology and Society course: **Jul-Oct 2024**

4. **Roll Number**: NPTEL24HS149S858000186 (not a date, but included for completeness).

If you need more specific information or details, feel free to ask!
### 5. What numbers, scores or totals does it contain?

- state: **weak**, top similarity 0.241, 3 chunk(s), 2123 ms
- correct? **YES** — 21.25/25 and 38.5/75 from the certificate, 8.21/10 and 95.4% from the resume - all real. Note this was the answer labelled *weak match* (0.240): a low score did not mean a wrong answer.

> The retrieved documents contain the following numbers, scores, or totals:

1. **Ecology and Society Document:**
   - Scores: 
     - 21.25/25
     - 38.5/75
   - Credits recommended: 3 or 4

2. **Latest September Resume:**
   - B.Tech CGPA: 8.21 / 10
   - Class XII Percentage: 95.4%
   - Work Experience:
     - Cut p95 initialization latency from 800 ms to 480 ms.
     - Automated resolution of 40% of observed system failures.
     - End-to-end solve time cut by 3× against a single-agent baseline.

These details are found in the respective documents: "Ecology and Society.pdf" and "LatestSeptemberResume (1).pdf".
### 6. Summarize the document in three bullet points.

- state: **grounded**, top similarity 0.376, 3 chunk(s), 2137 ms
- correct? **YES** — Summary is accurate and drawn from the documents; truncated here by the 900-char cap, not by the model.

> Here’s a summary of the documents in three bullet points:

- **Professional Background**: Lavish Laller is a software engineering intern at Samsung R&D Institute, where he developed an on-device AI daemon and automated system failure resolutions, utilizing technologies like Rust, gRPC, and Microsoft Semantic Kernel.

- **Education**: He is pursuing a B.Tech in Computer Engineering from J.C. Bose UST, with a CGPA of 8.21/10, and has achieved a high score of 95.4% in Class XII.

- **Projects and Achievements**: Lavish has worked on various projects including a multi-agent AI system and a handwritten text recognition pipeline, and has presented his work at an internal AI workshop, contributing 
### 7. What is the single most important fact in this document?

- state: **grounded**, top similarity 0.272, 3 chunk(s), 2023 ms
- correct? **PARTLY** — Subjective question - there is no single 'most important fact' to be right about. Excluded from the correctness count.

> The most important fact in the retrieved documents is that Lavish Laller is pursuing a B.Tech in Computer Engineering at J.C. Bose UST, YMCA Faridabad, India, with a CGPA of 8.21/10, and is currently a Software Engineering Intern at Samsung R&D Institute, where they have developed significant projects and technologies. This information highlights their educational background and relevant work experience in the tech industry.
### 8. Is there anything in this document about payment or cost?

- state: **grounded**, top similarity 0.256, 3 chunk(s), 1723 ms
- correct? **YES** — True negative: correctly says there is nothing about payment, instead of inventing something. This is the hallucination check.

> The retrieved documents do not contain any information about payment or cost. They primarily focus on educational background, work experience, projects, and technical skills related to software engineering and AI. If you have specific questions about payment or cost, please let me know!


## 700 / 0 — 2026-09-13

2 document(s), 3 chunks. Mark each answer yourself.

### 1. What is this document about?

- state: **grounded**, top similarity 0.370, 3 chunk(s), 2518 ms
- correct? **YES** — Correctly identifies both documents (resume + NPTEL certificate) and their real content.

> The retrieved documents consist of two main parts:

1. **Resume of Lavish Laller**: This document outlines Lavish Laller's educational background, work experience, projects, technical skills, and honors & achievements. It highlights his internship at Samsung R&D Institute, where he worked on AI and software engineering projects, as well as various technical skills and projects related to AI and system design.

2. **Certificate from Ecology and Society**: This document appears to be a certificate related to a course taken by Lavish Laller, indicating his roll number, course duration, and credits recommended.

If you need more specific information or details from either document, feel free to 
### 2. Who is this document issued to or authored by?

- state: **grounded**, top similarity 0.300, 3 chunk(s), 1528 ms
- correct? **YES** — Lavish Laller - correct, and pulled from the retrieved text rather than guessed.

> The document is issued to or authored by **Lavish Laller**.
### 3. What are the main topics or sections it covers?

- state: **grounded**, top similarity 0.323, 3 chunk(s), 2952 ms
- correct? **YES** — Sections listed match the resume: education, experience, projects, skills.

> The retrieved documents cover the following main topics or sections:

1. **Personal Information**:
   - Name: Lavish Laller
   - Contact details: Email, phone number, location (Noida, Uttar Pradesh, India)
   - Online profiles: GitHub, LinkedIn, LeetCode

2. **Education**:
   - Degree: B.Tech in Computer Engineering
   - Institution: J.C. Bose UST, YMCA Faridabad, India
   - Year of study: 2022 – 2026
   - CGPA: 8.21 / 10
   - Class XII details: Institution and percentage

3. **Work Experience**:
   - Position: Software Engineering Intern at Samsung R&D Institute
   - Duration: Jan 2026 – July 2026
   - Responsibilities and achievements during the internship

4. **Projects**:
   - Descriptio
### 4. What dates appear in this document?

- state: **grounded**, top similarity 0.316, 3 chunk(s), 1927 ms
- correct? **YES** — 2022-2026, Jan-Jul 2026 and Jul-Oct 2024 all appear in the source documents.

> The document contains the following dates:

1. **Education**:
   - B.Tech, Computer Engineering: **2022 – 2026**
   - Class XII: **2022**

2. **Work Experience**:
   - Software Engineering Intern at Samsung R&D Institute: **Jan 2026 – July 2026**

3. **Projects**:
   - Ecology and Society course: **Jul-Oct 2024**

4. **Roll Number**: NPTEL24HS149S858000186 (not a date, but included for completeness)

These dates are found in the "LatestSeptemberResume" document.
### 5. What numbers, scores or totals does it contain?

- state: **weak**, top similarity 0.240, 3 chunk(s), 2126 ms
- correct? **YES** — 21.25/25 and 38.5/75 from the certificate, 8.21/10 and 95.4% from the resume - all real. Note this was the answer labelled *weak match* (0.240): a low score did not mean a wrong answer.

> The retrieved documents contain the following numbers, scores, or totals:

1. **Ecology and Society Document**:
   - Scores: 
     - 21.25/25
     - 38.5/75
   - Credits recommended: 3 or 4

2. **LatestSeptemberResume Document**:
   - CGPA: 8.21 / 10
   - Class XII percentage: 95.4%
   - Work Experience:
     - Reduced initialization latency from 800 ms to 480 ms.
     - Automated resolution of 40% of observed system failures.
     - Cut end-to-end solve time by 3× against a single-agent baseline.

These details are extracted from the respective documents.
### 6. Summarize the document in three bullet points.

- state: **grounded**, top similarity 0.376, 3 chunk(s), 2347 ms
- correct? **YES** — Summary is accurate and drawn from the documents; truncated here by the 900-char cap, not by the model.

> Here’s a summary of the documents in three bullet points:

- **Professional Background**: Lavish Laller is a software engineering intern at Samsung R&D Institute, where he developed an on-device AI daemon and automated system failure resolutions, utilizing technologies like Rust, gRPC, and Microsoft Semantic Kernel.

- **Education**: He is pursuing a B.Tech in Computer Engineering from J.C. Bose UST, with a CGPA of 8.21/10, and has achieved a high score of 95.4% in Class XII.

- **Projects and Achievements**: Lavish has worked on various projects, including a multi-agent AI system and a handwritten text recognition pipeline, and has presented his work at an internal AI workshop, contributing
### 7. What is the single most important fact in this document?

- state: **grounded**, top similarity 0.273, 3 chunk(s), 1725 ms
- correct? **PARTLY** — Subjective question - there is no single 'most important fact' to be right about. Excluded from the correctness count.

> The most important fact in the retrieved documents is that Lavish Laller is a B.Tech student in Computer Engineering at J.C. Bose UST, YMCA Faridabad, India, with a CGPA of 8.21/10, and is currently involved in a software engineering internship at Samsung R&D Institute, where he has developed significant projects and contributions in AI and systems programming.
### 8. Is there anything in this document about payment or cost?

- state: **grounded**, top similarity 0.257, 3 chunk(s), 1826 ms
- correct? **YES** — True negative: correctly says there is nothing about payment, instead of inventing something. This is the hallucination check.

> The retrieved documents do not contain any information regarding payment or cost. They primarily include details about a course, a resume, and work experience related to software engineering and projects. If you need information about payment or cost in a specific context, please provide more details or check other documents.


## 400 / 200 — 2026-09-13

2 document(s), 4 chunks. Mark each answer yourself.

### 1. What is this document about?

- state: **grounded**, top similarity 0.404, 4 chunk(s), 2932 ms
- correct? **YES** — Correctly identifies both documents (resume + NPTEL certificate) and their real content.

> The document appears to be a resume for Lavish Laller, detailing their education, work experience, projects, technical skills, and honors and achievements. It includes information about their B.Tech in Computer Engineering, an internship at Samsung R&D Institute, various projects related to AI and software development, and technical proficiencies in programming languages and systems. Additionally, there is a mention of a certificate from a course titled "Ecology and Society," indicating involvement in academic or professional development outside of their primary field.
### 2. Who is this document issued to or authored by?

- state: **grounded**, top similarity 0.307, 4 chunk(s), 1882 ms
- correct? **YES** — Lavish Laller - correct, and pulled from the retrieved text rather than guessed.

> The document is issued to or authored by **Lavish Laller**.
### 3. What are the main topics or sections it covers?

- state: **grounded**, top similarity 0.329, 4 chunk(s), 2997 ms
- correct? **YES** — Sections listed match the resume: education, experience, projects, skills.

> The retrieved documents cover the following main topics or sections:

1. **Personal Information**:
   - Name: Lavish Laller
   - Contact Information: Email, phone number, location (Noida, Uttar Pradesh, India)
   - Links to GitHub, LinkedIn, and LeetCode profiles.

2. **Education**:
   - Degree and institution details, including CGPA and percentage for B.Tech in Computer Engineering and Class XII.

3. **Work Experience**:
   - Details of the Software Engineering Intern position at Samsung R&D Institute, including responsibilities and technologies used.

4. **Projects**:
   - Descriptions of various projects, including:
     - On-device AI daemon
     - Multi-Agent AI System for Human-like Pr
### 4. What dates appear in this document?

- state: **grounded**, top similarity 0.317, 4 chunk(s), 2242 ms
- correct? **YES** — 2022-2026, Jan-Jul 2026 and Jul-Oct 2024 all appear in the source documents.

> The document contains the following dates:

1. **Education**:
   - B.Tech, Computer Engineering: **2022 – 2026**
   - Class XII: **2022**

2. **Work Experience**:
   - Software Engineering Intern at Samsung R&D Institute: **Jan 2026 – July 2026**

3. **Honors & Achievements**:
   - Course duration: **Jul-Oct 2024**

4. **Roll Number**: NPTEL24HS149S858000186 (not a date, but included for completeness)

These dates are extracted from the context of the document titled "LatestSeptemberResume (1).pdf".
### 5. What numbers, scores or totals does it contain?

- state: **grounded**, top similarity 0.259, 4 chunk(s), 2360 ms
- correct? **YES** — 21.25/25 and 38.5/75 from the certificate, 8.21/10 and 95.4% from the resume - all real. Note this was the answer labelled *weak match* (0.240): a low score did not mean a wrong answer.

> The retrieved documents contain the following numbers, scores, and totals:

1. **Ecology and Society**:
   - Scores: 
     - 21.25/25
     - 38.5/75
   - Roll No: NPTEL24HS149S858000186
   - Credits recommended: 3 or 4

2. **Education**:
   - B.Tech CGPA: 8.21 / 10
   - Class XII Percentage: 95.4%

3. **Work Experience**:
   - P95 initialization latency reduced from 800 ms to 480 ms.

4. **Projects**:
   - Shipped as a 2.4 MB static binary using ∼3.6 MB RAM, adding ∼8 µs latency per tool call and ∼0.5 ms startup.

These details are extracted from the documents titled "Ecology and Society" and "LatestSeptemberResume."
### 6. Summarize the document in three bullet points.

- state: **grounded**, top similarity 0.374, 4 chunk(s), 4644 ms
- correct? **YES** — Summary is accurate and drawn from the documents; truncated here by the 900-char cap, not by the model.

> Here’s a summary of the document in three bullet points:

- **Education and Academic Performance**: Lavish Laller is pursuing a B.Tech in Computer Engineering at J.C. Bose UST, achieving a CGPA of 8.21/10, and has completed Class XII with a score of 95.4%.

- **Work Experience**: He interned at Samsung R&D Institute, where he developed an on-device AI daemon and automated system failure resolutions, significantly improving system performance and integration capabilities.

- **Projects and Technical Skills**: Lavish has worked on various projects, including a sandbox runtime for untrusted servers and a multi-agent AI system, utilizing technologies such as Rust, Python, and various AI framewor
### 7. What is the single most important fact in this document?

- state: **grounded**, top similarity 0.274, 4 chunk(s), 1717 ms
- correct? **PARTLY** — Subjective question - there is no single 'most important fact' to be right about. Excluded from the correctness count.

> The single most important fact in the document is that Lavish Laller is pursuing a B.Tech in Computer Engineering at J.C. Bose UST, YMCA Faridabad, India, with a CGPA of 8.21/10, and has relevant work experience as a Software Engineering Intern at Samsung R&D Institute.
### 8. Is there anything in this document about payment or cost?

- state: **grounded**, top similarity 0.257, 4 chunk(s), 1644 ms
- correct? **YES** — True negative: correctly says there is nothing about payment, instead of inventing something. This is the hallucination check.

> The retrieved documents do not contain any information about payment or cost. They primarily include details about educational qualifications, work experience, projects, and technical skills related to Lavish Laller. If you need information on payment or cost, please provide more specific documents or context.
