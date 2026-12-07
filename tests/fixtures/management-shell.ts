// Render-only selected-provider fixture. Never connect, initialize or activate.
import { ControlStore, profileSchema } from "../../src/modules/database-management/control-store";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { tmpdir } from "node:os";
const directory = process.argv[2], provider = process.argv[3];
if (!directory || path.dirname(path.resolve(directory)) !== path.resolve(tmpdir()) || !path.basename(directory).startsWith("it-assets-http-")) throw new Error("Expected an isolated HTTP fixture directory");
if (provider !== "mariadb" && provider !== "sqlserver" && provider !== "none") throw new Error("Invalid fixture provider");
const store = new ControlStore(directory);
let id: string | null = null;
try {
  if (provider !== "none") id = store.save(profileSchema.parse({ name: `Offline ${provider}`, provider, host: "127.0.0.1", port: 1, database: "shell_fixture", username: "fixture", password: "never-connected" }));
} finally { store.close(); }
const db = new DatabaseSync(path.join(directory, "control.sqlite"));
try {
  // Deliberately leave supervisor revision alone: this is a shell-render test,
  // not activation evidence. No worker is started against these profiles.
  db.prepare("UPDATE state SET active=? WHERE id=1").run(id);
} finally { db.close(); }
