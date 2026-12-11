"""Hand-written name lists used to find drugs and foods in text. These are vocabulary, not medical claims:
every statement the app makes comes from the fetched MedlinePlus / openFDA text."""

# generic name -> brand/common aliases
DRUGS: dict[str, list[str]] = {
    "warfarin": ["coumadin", "jantoven"], "clopidogrel": ["plavix"], "aspirin": [], "digoxin": ["lanoxin"],
    "atorvastatin": ["lipitor"], "simvastatin": ["zocor"], "rosuvastatin": ["crestor"], "lovastatin": ["mevacor"],
    "amlodipine": ["norvasc"], "nifedipine": ["procardia", "adalat"], "felodipine": ["plendil"],
    "lisinopril": ["zestril", "prinivil"], "enalapril": ["vasotec"], "ramipril": ["altace"], "captopril": ["capoten"],
    "losartan": ["cozaar"], "telmisartan": ["micardis"], "atenolol": ["tenormin"], "metoprolol": ["lopressor", "toprol"],
    "propranolol": ["inderal"], "furosemide": ["lasix"], "spironolactone": ["aldactone"], "hydrochlorothiazide": ["hctz"],
    "metformin": ["glucophage"], "glimepiride": ["amaryl"], "glipizide": ["glucotrol"], "pioglitazone": ["actos"],
    "sitagliptin": ["januvia"], "levothyroxine": ["synthroid", "eltroxin", "thyroxine"],
    "doxycycline": ["vibramycin"], "ciprofloxacin": ["cipro"], "levofloxacin": ["levaquin"], "azithromycin": ["zithromax"],
    "amoxicillin": ["amoxil"], "metronidazole": ["flagyl"], "tinidazole": ["tindamax"], "isoniazid": [],
    "rifampin": ["rifadin"], "ketoconazole": ["nizoral"], "itraconazole": ["sporanox"], "linezolid": ["zyvox"],
    "acetaminophen": ["paracetamol", "tylenol", "crocin", "dolo"], "ibuprofen": ["advil", "motrin", "brufen"],
    "naproxen": ["aleve"], "diclofenac": ["voltaren"], "prednisone": ["deltasone"], "omeprazole": ["prilosec"],
    "pantoprazole": ["protonix"], "famotidine": ["pepcid"], "lithium": ["lithobid"], "sertraline": ["zoloft"],
    "fluoxetine": ["prozac"], "phenelzine": ["nardil"], "tranylcypromine": ["parnate"], "carbamazepine": ["tegretol"],
    "phenytoin": ["dilantin"], "valproic acid": ["depakote", "valproate"], "theophylline": ["theo-24"],
    "alendronate": ["fosamax"], "allopurinol": ["zyloprim"], "colchicine": ["colcrys"], "methotrexate": ["trexall"],
    "tamoxifen": ["nolvadex"], "cyclosporine": ["neoral", "sandimmune"], "tacrolimus": ["prograf"],
    "sildenafil": ["viagra"], "cetirizine": ["zyrtec"], "loratadine": ["claritin"], "montelukast": ["singulair"],
    "carbidopa and levodopa": ["levodopa", "sinemet"], "tizanidine": ["zanaflex"], "buspirone": ["buspar"], "diazepam": ["valium"],
}

# food/drink/supplement -> (category, aliases)
FOODS: dict[str, tuple[str, list[str]]] = {
    "grapefruit": ("fruit", ["grapefruit juice", "pomelo", "seville orange"]),
    "alcohol": ("drink", ["alcoholic beverages", "alcoholic drinks", "beer", "wine", "liquor", "drinking alcohol"]),
    "milk": ("dairy", ["dairy", "dairy products", "milk products", "yogurt", "yoghurt", "cheese", "curd"]),
    "coffee": ("drink", ["caffeine", "caffeinated"]),
    "tea": ("drink", ["green tea"]),
    "leafy green vegetables": ("vegetable", ["leafy green", "green leafy", "spinach", "kale", "broccoli", "cabbage", "collard"]),
    "vitamin K": ("nutrient", ["vitamin k"]),
    "vitamin C": ("nutrient", ["vitamin c", "ascorbic acid"]),
    "calcium": ("nutrient", ["calcium-fortified", "calcium supplements"]),
    "iron": ("nutrient", ["iron supplements", "ferrous"]),
    "magnesium": ("nutrient", []),
    "potassium": ("nutrient", ["potassium-rich", "salt substitutes", "salt substitute", "bananas"]),
    "salt": ("nutrient", ["sodium", "salty", "low-salt", "low salt"]),
    "high-fat meal": ("meal", ["fatty meal", "high-fat", "high fat", "fatty foods"]),
    "fiber": ("nutrient", ["high-fiber", "high fiber", "bran", "dietary fiber"]),
    "soy": ("legume", ["soybean", "soy products", "soy milk"]),
    "tyramine foods": ("food", ["tyramine", "aged cheese", "cured meat", "fermented", "soy sauce", "sauerkraut"]),
    "licorice": ("food", ["black licorice", "liquorice"]),
    "garlic": ("herb", []), "ginger": ("herb", []), "ginkgo": ("herb", ["ginkgo biloba"]),
    "st. john's wort": ("herb", ["st john's wort", "hypericum"]),
    "cranberry": ("fruit", ["cranberry juice"]),
    "orange juice": ("drink", ["fruit juice", "apple juice", "juice"]),
    "antacids": ("supplement", ["antacid"]),
    "water": ("drink", ["glass of water", "full glass of water", "plenty of fluids", "fluids"]),
    "food": ("meal", ["with meals", "with food", "empty stomach", "after meals", "before meals", "with a meal"]),
    "diet": ("meal", ["low-fat diet", "low-sodium diet", "healthy diet", "diet"]),
}

# Wording that sets the rule-based advice label.
ADVICE_PATTERNS: list[tuple[str, str]] = [
    ("avoid", r"\b(discontinue (consumption|drinking|use of alcohol)|do not|don't|avoid|should not|must not|never|contraindicated|not recommended|limit)\b"),
    ("separate", r"\b(hours? (before|after|apart)|apart from|separate|at least \d+ (hours?|minutes?)|wait \d+)\b"),
    ("with_food", r"\b(with (a )?(meal|food|full glass of water)|after (a )?meals?|take .* with food|empty stomach)\b"),
    ("monitor", r"\b(ask your doctor|talk to your doctor|check with|tell your doctor|consistent|monitor|keep .* steady)\b"),
]
