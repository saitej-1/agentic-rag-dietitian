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
    "orange juice": ("drink", ["fruit juice", "apple juice"]),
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


# ---- Second batch: more medicines (incl. common Indian brands) and foods. Same rules: vocabulary only. ----
_DRUGS_MORE: dict[str, list[str]] = {
    # stomach
    "rabeprazole": ["aciphex", "rablet"], "esomeprazole": ["nexium", "nexpro"], "lansoprazole": ["prevacid"],
    "ondansetron": ["zofran", "ondem"], "metoclopramide": ["reglan"], "loperamide": ["imodium"],
    "ursodiol": ["ursodeoxycholic acid"], "sulfasalazine": ["azulfidine"], "mesalamine": ["asacol"],
    # heart, pressure, cholesterol
    "valsartan": ["diovan"], "olmesartan": ["benicar"], "candesartan": ["atacand"], "bisoprolol": ["zebeta"],
    "carvedilol": ["coreg"], "clonidine": ["catapres"], "hydralazine": [], "isosorbide mononitrate": ["imdur"],
    "torsemide": ["demadex"], "chlorthalidone": [], "ezetimibe": ["zetia"], "fenofibrate": ["tricor"],
    "gemfibrozil": ["lopid"], "pravastatin": ["pravachol"], "apixaban": ["eliquis"], "rivaroxaban": ["xarelto"],
    "ticagrelor": ["brilinta"], "tamsulosin": ["flomax"], "finasteride": ["proscar"], "tadalafil": ["cialis"],
    # diabetes and thyroid
    "glyburide": ["glibenclamide", "diabeta"], "linagliptin": ["tradjenta"], "empagliflozin": ["jardiance"],
    "dapagliflozin": ["farxiga"], "canagliflozin": ["invokana"], "methimazole": ["tapazole"], "liothyronine": ["cytomel"],
    # infections
    "amoxicillin and clavulanate": ["augmentin", "co-amoxiclav"], "cephalexin": ["cefalexin", "keflex"],
    "cefuroxime": ["ceftin"], "cefdinir": ["omnicef"], "cefixime": ["suprax"], "clarithromycin": ["biaxin"],
    "erythromycin": [], "clindamycin": ["cleocin"], "minocycline": ["minocin"], "moxifloxacin": ["avelox"],
    "ofloxacin": ["floxin"], "nitrofurantoin": ["macrobid"],
    "sulfamethoxazole and trimethoprim": ["co-trimoxazole", "bactrim", "septran"], "terbinafine": ["lamisil"],
    "fluconazole": ["diflucan"], "griseofulvin": ["gris-peg"], "acyclovir": ["zovirax"], "albendazole": ["albenza", "zentel"],
    "ivermectin": ["stromectol"], "praziquantel": ["biltricide"], "hydroxychloroquine": ["plaquenil", "hcqs"],
    "chloroquine": ["aralen"], "ethambutol": ["myambutol"], "pyrazinamide": [], "efavirenz": ["sustiva"],
    "lamivudine": ["epivir"], "tenofovir": ["viread"], "dolutegravir": ["tivicay"],
    # pain, steroids, allergy, lungs
    "tramadol": ["ultram"], "ketorolac": ["toradol"], "celecoxib": ["celebrex"], "meloxicam": ["mobic"],
    "indomethacin": ["indocin"], "prednisolone": ["orapred"], "dexamethasone": ["decadron"],
    "methylprednisolone": ["medrol"], "hydrocortisone": ["cortef"], "albuterol": ["salbutamol", "ventolin", "proair"],
    "fexofenadine": ["allegra"], "levocetirizine": ["xyzal"], "hydroxyzine": ["atarax"],
    "baclofen": ["lioresal"], "cyclobenzaprine": ["flexeril"], "methocarbamol": ["robaxin"], "sumatriptan": ["imitrex"],
    # brain and mood
    "gabapentin": ["neurontin"], "pregabalin": ["lyrica"], "amitriptyline": ["elavil"], "escitalopram": ["lexapro"],
    "clonazepam": ["klonopin", "rivotril"], "alprazolam": ["xanax"], "zolpidem": ["ambien"], "levetiracetam": ["keppra"],
    "lamotrigine": ["lamictal"], "olanzapine": ["zyprexa"], "risperidone": ["risperdal"], "quetiapine": ["seroquel"],
    "haloperidol": ["haldol"],
    # immune and cancer
    "azathioprine": ["imuran"], "mycophenolate": ["cellcept"], "letrozole": ["femara"], "anastrozole": ["arimidex"],
    # extra brands for medicines already listed
    "pantoprazole": ["pantocid", "pantop"], "aspirin": ["ecosprin"], "metformin": ["glycomet"],
    "levothyroxine": ["thyronorm"], "azithromycin": ["azithral"], "telmisartan": ["telma"], "atorvastatin": ["atorva"],
}
for _name, _aliases in _DRUGS_MORE.items():
    _cur = DRUGS.setdefault(_name, [])
    _cur.extend(a for a in _aliases if a not in _cur)

FOODS.update({
    "turmeric": ("herb", ["curcumin", "haldi"]), "fenugreek": ("herb", ["methi"]),
    "bitter melon": ("vegetable", ["bitter gourd", "karela"]), "amla": ("fruit", ["indian gooseberry"]),
    "ashwagandha": ("herb", []), "black pepper": ("herb", ["piperine"]), "cinnamon": ("herb", []),
    "ginseng": ("herb", []), "kava": ("herb", []), "valerian": ("herb", []),
    "pomegranate": ("fruit", ["pomegranate juice"]), "papaya": ("fruit", []), "avocado": ("fruit", []),
    "walnuts": ("food", ["walnut"]), "chocolate": ("food", ["cocoa"]), "honey": ("food", []),
    "oats": ("food", ["oatmeal"]), "pickles": ("food", ["pickled foods", "pickle"]), "spicy food": ("food", ["spicy foods"]),
    "energy drinks": ("drink", ["energy drink", "cola"]),
    "omega-3": ("supplement", ["fish oil", "omega-3 fatty acids"]), "vitamin D": ("nutrient", ["vitamin d"]),
    "vitamin E": ("nutrient", ["vitamin e"]), "vitamin B12": ("nutrient", ["vitamin b12", "cobalamin"]),
    "folic acid": ("nutrient", ["folate"]), "zinc": ("nutrient", []),
    "multivitamin": ("supplement", ["multivitamins"]), "probiotics": ("supplement", ["probiotic"]),
})
FOODS["milk"][1].extend(["buttermilk", "lassi", "ghee", "butter"])
