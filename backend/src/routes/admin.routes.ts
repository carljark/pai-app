import { Router } from 'express';
import { getUsers, updateUserPermissions, getLogs, deleteUser, getAnalytics } from '../controllers/admin.controller';
import { requireAdmin } from '../middlewares/auth.middleware';
import { inviteUser, resendInvitation } from '../controllers/admin-invite.controller';
import { exportProjects, importProjects, listExportable } from '../controllers/project-transfer.controller';
import { listSolicitudes, updateSolicitud } from '../controllers/solicitudes.controller';
import { getAuditStats, getRequestEntry, listActions, listEvents, listRequests } from '../controllers/audit.controller';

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
// Registro de actividad (plan 278)
router.get('/audit/requests', listRequests);
router.get('/audit/requests/:id', getRequestEntry);
router.get('/audit/events', listEvents);
router.get('/audit/actions', listActions);
router.get('/audit/stats', getAuditStats);

export default router;
