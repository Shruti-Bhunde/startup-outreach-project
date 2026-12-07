"""Text normalization and configurable skill vocabulary for CV processing."""

import re

# Canonical skill vocabulary mapped to matching regex patterns.
# Uses explicit lookarounds so short tokens (C, R, Go, ML, AI) do not match inside unrelated words.
SKILL_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("Python", re.compile(r"(?<![A-Za-z0-9_])python(?![A-Za-z0-9_])", re.I)),
    ("Java", re.compile(r"(?<![A-Za-z0-9_])java(?![A-Za-z0-9_]|script)", re.I)),
    ("C++", re.compile(r"(?<![A-Za-z0-9_])c\+\+(?![A-Za-z0-9_])", re.I)),
    ("C#", re.compile(r"(?<![A-Za-z0-9_])c#(?![A-Za-z0-9_])", re.I)),
    ("C", re.compile(r"(?<![A-Za-z0-9_.+#])c(?![A-Za-z0-9_.+#])")),
    ("Go", re.compile(r"(?<![A-Za-z0-9_])(?:golang|go)(?![A-Za-z0-9_])", re.I)),
    ("Rust", re.compile(r"(?<![A-Za-z0-9_])rust(?![A-Za-z0-9_])", re.I)),
    ("JavaScript", re.compile(r"(?<![A-Za-z0-9_])(?:javascript|js)(?![A-Za-z0-9_])", re.I)),
    ("TypeScript", re.compile(r"(?<![A-Za-z0-9_])(?:typescript|ts)(?![A-Za-z0-9_])", re.I)),
    ("SQL", re.compile(r"(?<![A-Za-z0-9_])sql(?![A-Za-z0-9_])", re.I)),
    ("HTML", re.compile(r"(?<![A-Za-z0-9_])html5?(?![A-Za-z0-9_])", re.I)),
    ("CSS", re.compile(r"(?<![A-Za-z0-9_])css3?(?![A-Za-z0-9_])", re.I)),
    ("React", re.compile(r"(?<![A-Za-z0-9_])react(?:\.?js)?(?![A-Za-z0-9_])", re.I)),
    ("Next.js", re.compile(r"(?<![A-Za-z0-9_])next\.?js(?![A-Za-z0-9_])", re.I)),
    ("Angular", re.compile(r"(?<![A-Za-z0-9_])angular(?![A-Za-z0-9_])", re.I)),
    ("Vue.js", re.compile(r"(?<![A-Za-z0-9_])vue(?:\.?js)?(?![A-Za-z0-9_])", re.I)),
    ("Tailwind CSS", re.compile(r"(?<![A-Za-z0-9_])tailwind(?:\s*css)?(?![A-Za-z0-9_])", re.I)),
    ("Node.js", re.compile(r"(?<![A-Za-z0-9_])node\.?js(?![A-Za-z0-9_])", re.I)),
    ("Express.js", re.compile(r"(?<![A-Za-z0-9_])express(?:\.?js)?(?![A-Za-z0-9_])", re.I)),
    ("FastAPI", re.compile(r"(?<![A-Za-z0-9_])fastapi(?![A-Za-z0-9_])", re.I)),
    ("Django", re.compile(r"(?<![A-Za-z0-9_])django(?![A-Za-z0-9_])", re.I)),
    ("Flask", re.compile(r"(?<![A-Za-z0-9_])flask(?![A-Za-z0-9_])", re.I)),
    ("Spring Boot", re.compile(r"(?<![A-Za-z0-9_])spring\s*boot(?![A-Za-z0-9_])", re.I)),
    ("REST API", re.compile(r"(?<![A-Za-z0-9_])rest(?:ful)?\s*apis?(?![A-Za-z0-9_])", re.I)),
    ("GraphQL", re.compile(r"(?<![A-Za-z0-9_])graphql(?![A-Za-z0-9_])", re.I)),
    ("MySQL", re.compile(r"(?<![A-Za-z0-9_])mysql(?![A-Za-z0-9_])", re.I)),
    ("PostgreSQL", re.compile(r"(?<![A-Za-z0-9_])(?:postgresql|postgres)(?![A-Za-z0-9_])", re.I)),
    ("MongoDB", re.compile(r"(?<![A-Za-z0-9_])mongodb(?![A-Za-z0-9_])", re.I)),
    ("Redis", re.compile(r"(?<![A-Za-z0-9_])redis(?![A-Za-z0-9_])", re.I)),
    ("Docker", re.compile(r"(?<![A-Za-z0-9_])docker(?![A-Za-z0-9_])", re.I)),
    ("Kubernetes", re.compile(r"(?<![A-Za-z0-9_])(?:kubernetes|k8s)(?![A-Za-z0-9_])", re.I)),
    ("AWS", re.compile(r"(?<![A-Za-z0-9_])(?:aws|amazon web services)(?![A-Za-z0-9_])", re.I)),
    ("GCP", re.compile(r"(?<![A-Za-z0-9_])(?:gcp|google cloud platform)(?![A-Za-z0-9_])", re.I)),
    ("Azure", re.compile(r"(?<![A-Za-z0-9_])(?:azure|microsoft azure)(?![A-Za-z0-9_])", re.I)),
    ("Linux", re.compile(r"(?<![A-Za-z0-9_])linux(?![A-Za-z0-9_])", re.I)),
    ("Git", re.compile(r"(?<![A-Za-z0-9_])git(?![A-Za-z0-9_]|hub|lab)", re.I)),
    ("GitHub", re.compile(r"(?<![A-Za-z0-9_])github(?![A-Za-z0-9_])", re.I)),
    ("CI/CD", re.compile(r"(?<![A-Za-z0-9_])ci\s*/\s*cd(?![A-Za-z0-9_])", re.I)),
    ("Machine Learning", re.compile(r"(?<![A-Za-z0-9_])(?:machine\s+learning|ml)(?![A-Za-z0-9_])", re.I)),
    ("Deep Learning", re.compile(r"(?<![A-Za-z0-9_])deep\s+learning(?![A-Za-z0-9_])", re.I)),
    ("Artificial Intelligence", re.compile(r"(?<![A-Za-z0-9_])(?:artificial\s+intelligence|ai)(?![A-Za-z0-9_])", re.I)),
    ("NLP", re.compile(r"(?<![A-Za-z0-9_])(?:nlp|natural\s+language\s+processing)(?![A-Za-z0-9_])", re.I)),
    ("Computer Vision", re.compile(r"(?<![A-Za-z0-9_])computer\s+vision(?![A-Za-z0-9_])", re.I)),
    ("LLMs", re.compile(r"(?<![A-Za-z0-9_])(?:llms?|large\s+language\s+models?)(?![A-Za-z0-9_])", re.I)),
    ("Generative AI", re.compile(r"(?<![A-Za-z0-9_])(?:generative\s+ai|genai)(?![A-Za-z0-9_])", re.I)),
    ("LangChain", re.compile(r"(?<![A-Za-z0-9_])langchain(?![A-Za-z0-9_])", re.I)),
    ("PyTorch", re.compile(r"(?<![A-Za-z0-9_])pytorch(?![A-Za-z0-9_])", re.I)),
    ("TensorFlow", re.compile(r"(?<![A-Za-z0-9_])tensorflow(?![A-Za-z0-9_])", re.I)),
    ("scikit-learn", re.compile(r"(?<![A-Za-z0-9_])(?:scikit-learn|sklearn)(?![A-Za-z0-9_])", re.I)),
    ("Pandas", re.compile(r"(?<![A-Za-z0-9_])pandas(?![A-Za-z0-9_])", re.I)),
    ("NumPy", re.compile(r"(?<![A-Za-z0-9_])numpy(?![A-Za-z0-9_])", re.I)),
    ("OpenCV", re.compile(r"(?<![A-Za-z0-9_])opencv(?![A-Za-z0-9_])", re.I)),
    ("Data Science", re.compile(r"(?<![A-Za-z0-9_])data\s+science(?![A-Za-z0-9_])", re.I)),
    ("Data Analysis", re.compile(r"(?<![A-Za-z0-9_])data\s+analysis(?![A-Za-z0-9_])", re.I)),
    ("Microservices", re.compile(r"(?<![A-Za-z0-9_])microservices?(?![A-Za-z0-9_])", re.I)),
    ("System Design", re.compile(r"(?<![A-Za-z0-9_])system\s+design(?![A-Za-z0-9_])", re.I)),
    ("Agile", re.compile(r"(?<![A-Za-z0-9_])agile(?![A-Za-z0-9_])", re.I)),
    ("Communication", re.compile(r"(?<![A-Za-z0-9_])communication(?![A-Za-z0-9_])", re.I)),
    ("Problem Solving", re.compile(r"(?<![A-Za-z0-9_])problem[\s-]+solving(?![A-Za-z0-9_])", re.I)),
    ("Leadership", re.compile(r"(?<![A-Za-z0-9_])leadership(?![A-Za-z0-9_])", re.I)),
]


def clean_text(text: str) -> str:
    """Normalize line endings and collapse excessive blank lines while preserving structure."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in normalized.split("\n")]
    cleaned_lines: list[str] = []
    prev_blank = False
    for line in lines:
        if not line:
            if not prev_blank:
                cleaned_lines.append("")
            prev_blank = True
        else:
            cleaned_lines.append(line)
            prev_blank = False
    return "\n".join(cleaned_lines).strip()


def extract_skills_from_text(text: str) -> list[str]:
    """Detect skills from CV text using boundary-safe regex patterns."""
    found: list[str] = []
    for canonical_name, pattern in SKILL_PATTERNS:
        if pattern.search(text):
            found.append(canonical_name)
    return found


EQUIVALENT_TERM_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(?<![A-Za-z0-9_])ml(?![A-Za-z0-9_])", re.I), "machine learning"),
    (re.compile(r"(?<![A-Za-z0-9_])ai(?![A-Za-z0-9_])", re.I), "artificial intelligence"),
    (re.compile(r"(?<![A-Za-z0-9_])genai(?![A-Za-z0-9_])", re.I), "generative artificial intelligence"),
    (re.compile(r"(?<![A-Za-z0-9_])js(?![A-Za-z0-9_])", re.I), "javascript"),
    (re.compile(r"(?<![A-Za-z0-9_])ts(?![A-Za-z0-9_])", re.I), "typescript"),
    (re.compile(r"(?<![A-Za-z0-9_])llms?(?![A-Za-z0-9_])", re.I), "large language model"),
    (re.compile(r"(?<![A-Za-z0-9_])llmops(?![A-Za-z0-9_])", re.I), "large language model operations"),
    (re.compile(r"(?<![A-Za-z0-9_])nlp(?![A-Za-z0-9_])", re.I), "natural language processing"),
    (re.compile(r"(?<![A-Za-z0-9_])vlms?(?![A-Za-z0-9_])", re.I), "vision language model"),
    (re.compile(r"(?<![A-Za-z0-9_])k8s(?![A-Za-z0-9_])", re.I), "kubernetes"),
    (re.compile(r"(?<![A-Za-z0-9_])postgres(?![A-Za-z0-9_])", re.I), "postgresql"),
    (re.compile(r"(?<![A-Za-z0-9_])sklearn(?![A-Za-z0-9_])", re.I), "scikit learn"),
    (re.compile(r"(?<![A-Za-z0-9_])devtools(?![A-Za-z0-9_])", re.I), "developer tools"),
    (re.compile(r"(?<![A-Za-z0-9_])saas(?![A-Za-z0-9_])", re.I), "software as a service saas"),
    (re.compile(r"(?<![A-Za-z0-9_])edtech(?![A-Za-z0-9_])", re.I), "education technology edtech"),
    (re.compile(r"(?<![A-Za-z0-9_])healthtech(?![A-Za-z0-9_])", re.I), "healthcare technology healthtech"),
    (re.compile(r"(?<![A-Za-z0-9_])fintech(?![A-Za-z0-9_])", re.I), "financial technology fintech"),
    (re.compile(r"(?<![A-Za-z0-9_])sre(?![A-Za-z0-9_])", re.I), "site reliability engineering"),
    (re.compile(r"(?<![A-Za-z0-9_])apm(?![A-Za-z0-9_])", re.I), "application performance monitoring"),
    (re.compile(r"(?<![A-Za-z0-9_])ocr(?![A-Za-z0-9_])", re.I), "optical character recognition"),
]


def normalize_matching_text(text: str) -> str:
    """Normalize text and expand known equivalent technology/domain abbreviations."""
    if not text:
        return ""
    out = re.sub(r"[/|•,;:()\[\]{}]+", " ", text)
    out = re.sub(r"\s+", " ", out).strip()
    for pattern, replacement in EQUIVALENT_TERM_RULES:
        out = pattern.sub(replacement, out)
    # Normalize dotted framework names like React.js / Node.js / Next.js consistently
    out = re.sub(r"\b(react|node|next|vue)\.js\b", r"\1js", out, flags=re.I)
    out = re.sub(r"\s+", " ", out).strip().lower()
    return out

