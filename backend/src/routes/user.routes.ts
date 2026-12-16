import { Router } from 'express';
import { getSession, getUserDirectory } from '../controllers/user.controller';
import { getOnboarding, updateOnboarding } from '../controllers/onboarding.controller';
import { getLastView, updateLastView } from '../controllers/last-view.controller';
import { getMyTokens, createMyToken, revokeMyToken } from '../controllers/api-token.controller';
import { requireApproved } from '../middlewares/auth.middleware';

const router = Router();

router.get('/directory', getUserDirectory);
router.get('/me/session', getSession);
router.get('/me/onboarding', getOnboarding);
router.patch('/me/onboarding', updateOnboarding);
router.get('/me/last-view', getLastView);
router.put('/me/last-view', updateLastView);
// Tokens de conexión con asistentes de IA (servidor MCP)
router.get('/me/tokens', getMyTokens);
router.post('/me/tokens', requireApproved, createMyToken);
router.delete('/me/tokens/:id', revokeMyToken);

export default router;
