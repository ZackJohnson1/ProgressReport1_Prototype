const express = require("express");
const axios = require("axios");
require("dotenv").config();


const app = express();
app.use(express.static("public"));
const PORT = process.env.PORT || 3000;


const API_KEY = (process.env.SPOONACULAR_KEY || "").trim();
const keyFp = API_KEY ? `${API_KEY.slice(0,8)}...${API_KEY.slice(-4)}` : "NONE";


console.log("Booting 4SIXSEVEN recipe proto…");
console.log("PORT:", PORT);
console.log("Key fingerprint:", keyFp, "len:", API_KEY.length);


// Health
app.get("/health", (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));


// Spoonacular findByIngredients
function normalizeSpoon(rec) {
  return {
    id: rec.id,
    title: rec.title,
    image: rec.image,
    usedIngredientCount: rec.usedIngredientCount ?? 0,
    missedIngredientCount: rec.missedIngredientCount ?? 0,
    usedIngredients: (rec.usedIngredients || []).map(i => i.name),
    missedIngredients: (rec.missedIngredients || []).map(i => i.name),
    source: "spoonacular",
  };
}


// TheMealDB backup API
function normalizeMealDB(rec) {
  return {
    id: rec.idMeal,
    title: rec.strMeal,
    image: rec.strMealThumb,
    usedIngredientCount: null,
    missedIngredientCount: null,
    usedIngredients: null,
    missedIngredients: null,
    source: "themealdb",
  };
}


// Fallback Helper Functions for TheMealDB
async function mealDbByIngredient(ingredient, limit = 5) {
  const first = String(ingredient).split(",")[0].trim();
  const url = `https://www.themealdb.com/api/json/v1/1/filter.php?i=${encodeURIComponent(first)}`;
  const { data } = await axios.get(url, { timeout: 10000, validateStatus: () => true });
  const meals = data?.meals || [];
  return meals.slice(0, limit).map(normalizeMealDB);
}


async function mealDbById(id) {
  const url = `https://www.themealdb.com/api/json/v1/1/lookup.php?i=${encodeURIComponent(id)}`;
  const { data } = await axios.get(url, { timeout: 10000, validateStatus: () => true });
  const m = data?.meals?.[0];
  if (!m) return null;
  return {
    id: m.idMeal,
    title: m.strMeal,
    readyInMinutes: null,
    servings: null,
    image: m.strMealThumb,
    sourceUrl: m.strSource || null,
    steps: m.strInstructions
      ? m.strInstructions.split(/\r?\n/).filter(Boolean).map((s, i) => ({ n: i + 1, step: s }))
      : [],
    source: "themealdb",
  };
}


app.get("/recipes", async (req, res) => {
  try {
    const ingredients = String(req.query.ingredients || "").trim();
    const limit = Number.parseInt(String(req.query.limit || "5"), 10);
    const safeLimit = Number.isFinite(limit) ? limit : 5;

    if (!ingredients) return res.status(400).json({ error: "Provide ?ingredients=a,b,c" });
    if (API_KEY) {  // default Spoonacular if theres a key
      const url = "https://api.spoonacular.com/recipes/findByIngredients";
      const params = {
        ingredients,
        number: safeLimit,
        apiKey: API_KEY,
      };

      console.log("→ GET Spoonacular /findByIngredients (masked key)", keyFp);
      const spoon = await axios.get(url, {
        params,
        timeout: 10000,
        validateStatus: () => true,
      });

      if (Array.isArray(spoon.data)) {
        return res.json({ count: spoon.data.length, results: spoon.data.map(normalizeSpoon) });
      }

      if (spoon.status === 401) {
        console.warn("Spoonacular Failure — using TheMealDB fallback.");
        const fallback = await mealDbByIngredient(ingredients, safeLimit);
        return res.json({ count: fallback.length, results: fallback, note: "fallback:themealdb" });
      }
      return res.status(spoon.status || 502).json({ error: "Upstream error", detail: spoon.data });
    }

    const fallback = await mealDbByIngredient(ingredients, safeLimit);
    return res.json({ count: fallback.length, results: fallback, note: "fallback:themealdb" });
  } catch (err) {
    const status = err.response?.status || 500;
    res.status(status).json({ error: "Upstream error", detail: err.response?.data || err.message });
  }
});


app.get("/recipes/:id", async (req, res) => {
  try {
    const id = String(req.params.id);

    if (API_KEY) {
      const url = `https://api.spoonacular.com/recipes/${id}/information`;
      console.log("→ GET Spoonacular /information (masked key)", keyFp);
      const rsp = await axios.get(url, {
        params: { includeNutrition: false, apiKey: API_KEY }, 
        timeout: 10000,
        validateStatus: () => true,
      });

      if (!rsp.data?.status && rsp.data?.id) {
        const d = rsp.data;
        return res.json({
          id: d.id,
          title: d.title,
          readyInMinutes: d.readyInMinutes ?? null,
          servings: d.servings ?? null,
          image: d.image ?? null,
          sourceUrl: d.sourceUrl ?? null,
          steps: (d.analyzedInstructions?.[0]?.steps || []).map(s => ({ n: s.number, step: s.step })),
          source: "spoonacular",
        });
      }

      if (rsp.status === 401) {
        console.warn("Spoonacular 401 on /:id — using TheMealDB fallback.");
        const fb = await mealDbById(id);
        if (fb) return res.json(fb);
        return res.status(404).json({ error: "Not found (fallback)" });
      }
      return res.status(rsp.status || 502).json({ error: "Upstream error", detail: rsp.data });
    }

    const fb = await mealDbById(id);
    if (fb) return res.json(fb);
    return res.status(404).json({ error: "Not found (fallback)" });
  } catch (err) {
    const status = err.response?.status || 500;
    res.status(status).json({ error: "Upstream error", detail: err.response?.data || err.message });
  }
});


app.listen(PORT, () => {
  console.log(`Server listening → http://localhost:${PORT}/health`);
  console.log(`Try: /recipes?ingredients=chicken,tomato,garlic&limit=5`);
});
