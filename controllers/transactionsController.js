const pool = require("../config/db");

// ➕ ADD TRANSACTION
// ➕ ADD TRANSACTION - UPDATED VERSION
exports.addTransaction = async (req, res) => {
  try {
    const {
      type,
      title,
      amount,
      category = "Other",
      description = "",
      division = "personal",
      date = new Date(),
      account_id = 1,
      from_account_id = 1,  // NEW: for transfers
      to_account_id = 2     // NEW: for transfers
    } = req.body;

    console.log("Received data:", req.body); // Debug log

    let result;
    
    if (type === "transfer") {
      // Handle transfer - insert with from/to accounts
      result = await pool.query(
        `INSERT INTO transactions 
        (type, title, amount, category, description, division, date, from_account_id, to_account_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [type, title, amount, category, description, division, date, from_account_id, to_account_id]
      );
      
      // Update both account balances for transfer
      await pool.query(
        "UPDATE accounts SET balance = balance - $1 WHERE id = $2", 
        [amount, from_account_id]
      );
      await pool.query(
        "UPDATE accounts SET balance = balance + $1 WHERE id = $2", 
        [amount, to_account_id]
      );
      
    } else {
      // Handle income/expense - use account_id
      result = await pool.query(
        `INSERT INTO transactions 
        (type, title, amount, category, description, division, date, account_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [type, title, amount, category, description, division, date, account_id]
      );
      
      // Update account balance
      if (type === "income") {
        await pool.query(
          "UPDATE accounts SET balance = balance + $1 WHERE id = $2", 
          [amount, account_id]
        );
      } else if (type === "expense") {
        await pool.query(
          "UPDATE accounts SET balance = balance - $1 WHERE id = $2", 
          [amount, account_id]
        );
      }
    }

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("Add transaction error:", err);
    res.status(500).json({ error: err.message });
  }
};

// 📄 GET ALL TRANSACTIONS
// 📄 GET ALL TRANSACTIONS
exports.getTransactions = async (req, res) => {
  try {
    const { type, startDate, endDate, division, category } = req.query;
    
    let query = "SELECT * FROM transactions WHERE 1=1";
    const values = [];
    let paramCount = 0;

    if (type) {
      paramCount++;
      query += ` AND type = $${paramCount}`;
      values.push(type.toLowerCase());
    }

    if (division) {
      paramCount++;
      query += ` AND division = $${paramCount}`;
      values.push(division);
    }

    if (category) {
      paramCount++;
      query += ` AND category = $${paramCount}`;
      values.push(category);
    }

    if (startDate && endDate) {
      paramCount++;
      query += ` AND date >= $${paramCount}`;
      values.push(startDate);
      
      paramCount++;
      query += ` AND date <= $${paramCount}`;
      values.push(endDate);
    }

    query += " ORDER BY date DESC";

    const result = await pool.query(query, values);
    
    // Ensure all fields are present for frontend
    const transactions = result.rows.map(txn => ({
      ...txn,
      from_account_id: txn.from_account_id || null,
      to_account_id: txn.to_account_id || null
    }));
    
    res.json(transactions);
  } catch (err) {
    console.error("Get transactions error:", err);
    res.status(500).json({ error: err.message });
  }
};

// ✏️ UPDATE TRANSACTION (12 hr rule)
exports.updateTransaction = async (req, res) => {
  try {
    const { id } = req.params;
    const check = await pool.query(
      "SELECT date FROM transactions WHERE id=$1", 
      [id]
    );

    if (check.rows.length === 0) {
      return res.status(404).json({ error: "Transaction not found" });
    }

    const txnTime = new Date(check.rows[0].date);
    const now = new Date();
    const hours = (now - txnTime) / (1000 * 60 * 60);

    if (hours > 12) {
      return res.status(403).json({ error: "Edit time expired (12 hours limit)" });
    }

    const { title, amount, category, description, division } = req.body;

    const updated = await pool.query(
      `UPDATE transactions 
       SET title=$1, amount=$2, category=$3, description=$4, division=$5 
       WHERE id=$6 RETURNING *`,
      [title, amount, category, description, division, id]
    );

    res.json(updated.rows[0]);
  } catch (err) {
    console.error("Update transaction error:", err);
    res.status(500).json({ error: err.message });
  }
};

// ❌ DELETE TRANSACTION
exports.deleteTransaction = async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM transactions WHERE id=$1 RETURNING *", 
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Transaction not found" });
    }
    
    res.json({ message: "Transaction deleted successfully" });
  } catch (err) {
    console.error("Delete transaction error:", err);
    res.status(500).json({ error: err.message });
  }
};

// 📊 TIME SUMMARY
exports.getSummary = async (req, res) => {
  try {
    const { period = "monthly" } = req.query;

    let filter = "";
    if (period === "monthly") {
      filter = "DATE_TRUNC('month', date) = DATE_TRUNC('month', CURRENT_DATE)";
    } else if (period === "weekly") {
      filter = "DATE_TRUNC('week', date) = DATE_TRUNC('week', CURRENT_DATE)";
    } else if (period === "yearly") {
      filter = "DATE_TRUNC('year', date) = DATE_TRUNC('year', CURRENT_DATE)";
    } else {
      return res.status(400).json({ error: "Invalid period" });
    }

    const result = await pool.query(`
      SELECT type, SUM(amount) as total
      FROM transactions
      WHERE ${filter}
      GROUP BY type
    `);

    let income = 0, expense = 0;
    result.rows.forEach(r => {
      if (r.type === "income") income = parseFloat(r.total) || 0;
      if (r.type === "expense") expense = parseFloat(r.total) || 0;
    });

    res.json({ 
      income, 
      expense, 
      balance: income - expense 
    });
  } catch (err) {
    console.error("Get summary error:", err);
    res.status(500).json({ error: err.message });
  }
};

// 📈 CATEGORY SUMMARY
exports.getCategorySummary = async (req, res) => {
  try {
    const { division } = req.query;
    
    let query = `
      SELECT category, type, SUM(amount) as total, COUNT(*) as count
      FROM transactions
      WHERE 1=1
    `;
    const values = [];
    
    if (division) {
      query += " AND division = $1";
      values.push(division);
    }
    
    query += " GROUP BY category, type ORDER BY total DESC";
    
    const result = await pool.query(query, values);
    res.json(result.rows);
  } catch (err) {
    console.error("Get category summary error:", err);
    res.status(500).json({ error: err.message });
  }
};



// Get all accounts
exports.getAccounts = async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name, type, balance FROM accounts ORDER BY name"
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Get accounts error:", err);
    res.status(500).json({ error: err.message });
  }
};