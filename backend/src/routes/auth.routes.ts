import { Router } from 'express';
import { register, login } from '../controllers/auth.controller';
import { forgotPassword, resetPassword, acceptInvitation } from '../controllers/access.controller';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/accept-invitation', acceptInvitation);

export default router;
