import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import basicAuth from "express-basic-auth";

dotenv.config(); // must be first

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log("EDITOR_PASSWORD:", process.env.EDITOR_PASSWORD); // debug

const app = express();
const PORT = 3000;

// Static files
app.use(express.static(path.join(__dirname, "src")));

// Serve vendor packages (e.g. marked) so the browser can load them if needed
app.use('/vendor/marked', express.static(path.join(__dirname, 'node_modules', 'marked', 'lib')));

app.use(
  "/editor",
  basicAuth({
    users: {
      [process.env.EDITOR_USER]: process.env.EDITOR_PASSWORD || "",
    },
    challenge: true,
  })
);


app.get("/editor", (req, res) => {
  res.sendFile(path.join(__dirname, "src", "editor", "editor.html"));
});

// Simple error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send("Something went wrong! Check server logs.");
});


app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
