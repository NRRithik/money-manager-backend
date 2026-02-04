require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();

// CORS for Vercel
app.use(cors({
  origin: "*",
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json());

// Test route
app.get("/", (req, res) => {
  res.json({ 
    message: "Money Manager API Running",
    version: "1.0.0",
    endpoints: {
      transactions: "/api/transactions",
      summary: "/api/transactions/summary",
      categorySummary: "/api/transactions/category-summary"
    }
  });
});

// API routes
app.use("/api/transactions", require("./routes/transactions"));

// Handle 404
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "Something went wrong!" });
});

// Export for Vercel
module.exports = app;

// For local development
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📚 API Documentation: http://localhost:${PORT}`);
  });
}