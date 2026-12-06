CREATE TABLE IF NOT EXISTS users (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bills (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INTEGER NOT NULL,
  name VARCHAR(150) NOT NULL,
  amount DECIMAL(12,2),
  classification VARCHAR(50),
  due_date DATE NOT NULL,
  recurrence VARCHAR(30) NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bills_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bill_occurrences (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bill_id INTEGER NOT NULL,
  occurrence_number INTEGER NOT NULL,
  due_date DATE NOT NULL,
  amount_due DECIMAL(12,2),
  status VARCHAR(20) NOT NULL DEFAULT 'upcoming'
    CHECK (status IN ('upcoming', 'pending', 'paid')),
  paid_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_occurrences_bill
    FOREIGN KEY (bill_id) REFERENCES bills(id)
    ON DELETE CASCADE,
  UNIQUE (bill_id, occurrence_number)
);

CREATE TABLE IF NOT EXISTS loans (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INTEGER NOT NULL,
  name VARCHAR(255) NOT NULL,
  principal_amount DECIMAL(12,2) NOT NULL,
  interest_rate DECIMAL(5,2) NOT NULL,
  duration_months INTEGER NOT NULL,
  total_interest DECIMAL(12,2) NOT NULL,
  total_repayment DECIMAL(12,2) NOT NULL,
  installment_count INTEGER NOT NULL,
  recurrence VARCHAR(50) NOT NULL,
  first_due_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_loans_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS loan_installments (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  loan_id INTEGER NOT NULL,
  installment_number INTEGER NOT NULL,
  due_date DATE NOT NULL,
  amount_due DECIMAL(12,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid')),
  paid_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_installments_loan
    FOREIGN KEY (loan_id) REFERENCES loans(id)
    ON DELETE CASCADE,
  UNIQUE (loan_id, installment_number)
);

-- Automatically update updated_at whenever a record changes.

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS bills_updated_at ON bills;
CREATE TRIGGER bills_updated_at
BEFORE UPDATE ON bills
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS bill_occurrences_updated_at ON bill_occurrences;
CREATE TRIGGER bill_occurrences_updated_at
BEFORE UPDATE ON bill_occurrences
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS loans_updated_at ON loans;
CREATE TRIGGER loans_updated_at
BEFORE UPDATE ON loans
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS loan_installments_updated_at ON loan_installments;
CREATE TRIGGER loan_installments_updated_at
BEFORE UPDATE ON loan_installments
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE IF NOT EXISTS payment_history (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INTEGER NOT NULL,

  bill_occurrence_id INTEGER UNIQUE,
  loan_installment_id INTEGER UNIQUE,

  amount_paid DECIMAL(12,2) NOT NULL,
  payment_date DATE NOT NULL,
  payment_method VARCHAR(50) NOT NULL,
  reference_number VARCHAR(150),
  notes TEXT,

  cloudinary_public_id VARCHAR(255),

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_payment_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_payment_bill_occurrence
    FOREIGN KEY (bill_occurrence_id)
    REFERENCES bill_occurrences(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_payment_loan_installment
    FOREIGN KEY (loan_installment_id)
    REFERENCES loan_installments(id)
    ON DELETE CASCADE,

  CONSTRAINT chk_payment_target
    CHECK (
      (bill_occurrence_id IS NOT NULL AND loan_installment_id IS NULL)
      OR
      (bill_occurrence_id IS NULL AND loan_installment_id IS NOT NULL)
    ),

  CONSTRAINT chk_payment_amount
    CHECK (amount_paid > 0)
);