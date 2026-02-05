require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();

// SIMPLE CORS - Allow everything
app.use(cors());

app.use(express.json());

// Test route
app.get("/", (req, res) => {
  res.json({ message: "Money Manager API Running" });
});

// API routes
app.use("/api/transactions", require("./routes/transactions"));

// Export for Vercel
module.exports = app;

// For local
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Server on port ${PORT}`));
}