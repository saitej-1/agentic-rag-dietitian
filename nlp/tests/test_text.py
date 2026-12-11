from app.text import chunk, sentences
from app.extract import foods_in, drugs_in, advice_type

def test_sentences_split_and_keep_abbreviations_simple():
    assert sentences("Take it daily. Avoid grapefruit! Ask your doctor?") == ["Take it daily.", "Avoid grapefruit!", "Ask your doctor?"]

def test_chunk_respects_limit_and_loses_nothing():
    text = " ".join(f"Sentence number {i} is here." for i in range(60))
    parts = chunk(text, 200)
    assert all(len(p) <= 200 for p in parts)
    assert " ".join(parts).split() == text.split()

def test_oversized_sentence_is_kept_whole():
    long = "word " * 300 + "end."
    assert chunk(long, 100) == [long.strip()]

def test_foods_and_drugs_found_by_alias_without_partial_words():
    assert foods_in("Avoid Grapefruit juice and milk products.") == ["grapefruit", "milk"]
    assert foods_in("Teapot and milkshake") == []
    assert drugs_in("Coumadin and Crocin") == ["warfarin", "acetaminophen"]

def test_advice_labels():
    assert advice_type("Do not drink alcohol.") == "avoid"
    assert advice_type("Take it at least 2 hours before milk.") == "separate"
    assert advice_type("Take it with food.") == "with_food"
    assert advice_type("Alcohol is also in this product.") == "mention"

def test_salt_names_are_not_foods():
    assert foods_in("Warfarin sodium tablets and losartan potassium") == []
    assert foods_in("Use salt substitutes with potassium carefully") == ["potassium"]
    assert advice_type("Discontinue consumption of alcoholic beverages.") == "avoid"

from app.extract import unsupported_terms

def test_unsupported_claims_are_flagged():
    passages = ["Soybean flour and dietary fiber may bind levothyroxine. Take it on an empty stomach."]
    assert unsupported_terms("Coffee may affect how levothyroxine works.", passages) == {"foods": ["coffee"], "drugs": []}
    assert unsupported_terms("Fiber can reduce absorption of levothyroxine.", passages) == {"foods": [], "drugs": []}

def test_saying_the_sources_do_not_mention_it_is_allowed():
    passages = ["Take it on an empty stomach."]
    assert unsupported_terms("The sources do not mention coffee.", passages) == {"foods": [], "drugs": []}

def test_other_medicine_in_answer_is_flagged():
    assert unsupported_terms("Atorvastatin is affected too.", ["Warfarin and leafy vegetables."])["drugs"] == ["atorvastatin"]

def test_vocabulary_has_no_ambiguous_names():
    from app.lexicon import DRUGS, FOODS
    seen = {}
    for g, al in DRUGS.items():
        for n in [g, *al]:
            assert seen.setdefault(n.lower(), g) == g, f"{n} belongs to two medicines"
    foods = {n.lower() for g, (_c, al) in FOODS.items() for n in [g, *al]}
    assert not foods & set(seen), foods & set(seen)
    assert len(DRUGS) > 150 and len(FOODS) > 50

def test_new_names_resolve():
    assert drugs_in("taking Augmentin and Nexpro") == ["amoxicillin and clavulanate", "esomeprazole"]
    assert foods_in("avoid fish oil and bitter gourd juice") == ["omega-3", "bitter melon"]
