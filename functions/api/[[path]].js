// Semua alamat /api/* diteruskan ke src/api.js
import { handle } from "../../src/api.js";

export const onRequest = ({ request, env }) => handle(request, env);
