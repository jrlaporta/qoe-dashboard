import multer from "multer";
import type { Express, Request, Response } from "express";
import { authenticatePortableRequest } from "./portableAuth";
import { parseQoeWorkbook } from "./qoe";
import { replaceQoeMonth } from "./qoeDb";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

export function registerQoeImportRoute(app: Express) {
  app.post("/api/qoe/import", upload.single("file"), async (req: Request, res: Response) => {
    try {
      const user = await authenticatePortableRequest(req);
      if (!user) { res.status(401).json({ error: "Sessão expirada. Entre novamente." }); return; }
      if (user.role !== "admin") { res.status(403).json({ error: "Somente administradores podem importar planilhas." }); return; }
      if (!req.file?.buffer) { res.status(400).json({ error: "Selecione uma planilha Excel." }); return; }
      const referenceMonth = typeof req.body.referenceMonth === "string" ? req.body.referenceMonth : "";
      const parsed = parseQoeWorkbook(req.file.buffer, referenceMonth);
      const imported = await replaceQoeMonth({ referenceMonth, sourceFilename: req.file.originalname || "planilha.xlsx", importedBy: user.id, scores: parsed.scores, rowsProcessed: parsed.rowsProcessed, daysProcessed: parsed.daysProcessed });
      res.json({ ok: true, importId: imported.id, referenceMonth, rowsProcessed: parsed.rowsProcessed, valuesProcessed: parsed.scores.length, daysProcessed: parsed.daysProcessed, warnings: parsed.warnings });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível processar a planilha.";
      res.status(/autentic|sessão|cookie/i.test(message) ? 401 : 400).json({ error: message });
    }
  });
}
