import { Router } from 'express';
import { getUsers, updateUserPermissions, getLogs, deleteUser, getAnalytics } from '../controllers/admin.controller';
import { requireAdmin } from '../middlewares/auth.middleware';
import { inviteUser, resendInvitation } from '../controllers/admin-invite.controller';
import { exportProjects, importProjects, listExportable } from '../controllers/project-transfer.controller';
import { listSolicitudes, updateSolicitud } from '../controllers/solicitudes.controller';

const router = Router();
router.use(requireAdmin);

router.get('/users', getUsers);
router.get('/logs', getLogs);
router.get('/analytics', getAnalytics);
router.post('/users/invite', inviteUser);
router.post('/users/:id/invite', resendInvitation);
router.put('/users/:id/permissions', updateUserPermissions);
router.put('/users/:id/role', updateUserPermissions);
router.put('/users/:id/ai', updateUserPermissions);
router.delete('/users/:id', deleteUser);
router.get('/projects/exportable', listExportable);
router.get('/projects/export', exportProjects);
router.post('/projects/import', importProjects);
router.get('/solicitudes', listSolicitudes);
router.patch('/solicitudes/:id', updateSolicitud);

export default router;
