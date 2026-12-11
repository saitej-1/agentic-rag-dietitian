-- Structured side of the app: who/what the interactions are about, plus user medicine lists.
-- Free text and embeddings live in MongoDB; the Python pipeline fills both from the same documents.
CREATE TABLE IF NOT EXISTS drugs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,            -- generic name, lower case
  medlineplus_url VARCHAR(255),
  openfda_set_id VARCHAR(64)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS drug_aliases (
  alias VARCHAR(80) PRIMARY KEY,               -- brand or common name, lower case
  drug_id INT NOT NULL,
  FOREIGN KEY (drug_id) REFERENCES drugs(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS foods (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  category VARCHAR(40) NOT NULL                -- fruit, dairy, drink, supplement, nutrient, ...
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_aliases (
  alias VARCHAR(80) PRIMARY KEY,
  food_id INT NOT NULL,
  FOREIGN KEY (food_id) REFERENCES foods(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- One row per sentence in an official source that mentions both a drug and a food term.
-- advice_type is a rule-based label from the sentence wording, never a clinical rating.
CREATE TABLE IF NOT EXISTS interactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  drug_id INT NOT NULL,
  food_id INT NOT NULL,
  advice_type ENUM('avoid','separate','with_food','monitor','mention') NOT NULL,
  sentence TEXT NOT NULL,
  source VARCHAR(40) NOT NULL,                 -- medlineplus | openfda
  source_url VARCHAR(255) NOT NULL,
  chunk_id VARCHAR(100) NOT NULL,               -- matching _id in MongoDB chunks
  FOREIGN KEY (drug_id) REFERENCES drugs(id) ON DELETE CASCADE,
  FOREIGN KEY (food_id) REFERENCES foods(id) ON DELETE CASCADE,
  INDEX idx_pair (drug_id, food_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_sessions (
  id CHAR(36) PRIMARY KEY,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_medicines (
  session_id CHAR(36) NOT NULL,
  drug_id INT NOT NULL,
  PRIMARY KEY (session_id, drug_id),
  FOREIGN KEY (session_id) REFERENCES user_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (drug_id) REFERENCES drugs(id) ON DELETE CASCADE
) ENGINE=InnoDB;
