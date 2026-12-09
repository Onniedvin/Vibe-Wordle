import json
import re
from pathlib import Path

INPUT_FILE = Path("nykysuomensanalista2024.txt")
OUTPUT_FILE = Path("words.json")

# Sallitaan vain suomen aakkoset (pieninä kirjaimina)
VALID_WORD_RE = re.compile(r"^[a-zåäö]{5}$")


def extract_five_letter_words(input_path: Path) -> list[str]:
    words: set[str] = set()

    with input_path.open("r", encoding="utf-8") as f:
        # Ohita otsikkorivi
        next(f, None)

        for line in f:
            line = line.strip()
            if not line:
                continue

            parts = line.split("\t")
            headword = parts[0].strip().lower()

            if VALID_WORD_RE.match(headword):
                words.add(headword)

    return sorted(words)


def main() -> None:
    words = extract_five_letter_words(INPUT_FILE)
    OUTPUT_FILE.write_text(
        json.dumps(words, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Tallennettu {len(words)} sanaa tiedostoon {OUTPUT_FILE}")


if __name__ == "__main__":
    main()