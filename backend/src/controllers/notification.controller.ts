import type { Response } from 'express';
import { Notification } from '../models/Notification';
import { Project, NOT_EXAMPLE } from '../models/Project';

function getNotifType(status: string): string {
  if (status === 'borrador' || status === 'publicado') return 'PROJECT_COMPLETED';
  if (status === 'error') return 'PROJECT_ERROR';
  return 'PROJECT_STATUS';
}

async function backfillNotificationsIfEmpty() {
  const count = await Notification.countDocuments({ recipientId: null });
  if (count > 0) return;

  const existingProjects = await Project.find(NOT_EXAMPLE).populate('userId', 'name email').limit(50);
  for (const p of existingProjects) {
    await Notification.create({
      projectId: p._id,
      userId: p.userId?._id ?? p.userId ?? null,
      userName: (p.userId as any)?.name || 'Profesor',
      userEmail: (p.userId as any)?.email,
      modules: p.modules || [],
      status: p.status,
      type: getNotifType(p.status),
      title: p.title || 'Proyecto Educativo',
      message: p.title || 'Proyecto Educativo',
      errorDetail: p.errorDetail ?? null,
      errorCode: (p as any).errorCode ?? null,
      errorParams: (p as any).errorParams ?? null,
      generationTimeMs: p.generationTimeMs ?? null,
      generationStartedAt: p.generationStartedAt ?? null,
      createdAt: p.createdAt,
      updatedAt: (p as any).updatedAt || p.createdAt
    });
  }
}

export const getNotifications = async (req: any, res: Response) => {
  try {
    await backfillNotificationsIfEmpty();
    // Las notificaciones generales las ven todos; las personales (invitaciones), solo su destinatario
    const visible = { $or: [{ recipientId: null }, { recipientId: req.user?._id }] };
    const notifications = await Notification.find(visible).populate('userId', 'name email').sort({ updatedAt: -1 }).limit(50);
    const result = notifications.map(n => {
      const obj = n.toObject ? n.toObject() : { ...n };
      const user = obj.userId as any;
      if (!obj.userEmail && user?.email) {
        obj.userEmail = user.email;
      }
      if ((!obj.userName || obj.userName === 'Profesor') && user?.name) {
        obj.userName = user.name;
      }
      return obj;
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: 'Error al obtener notificaciones' });
  }
};

export const markAllNotificationsAsRead = async (req: any, res: Response) => {
  try {
    const userId = req.user?._id;
    await Notification.updateMany({ readBy: { $ne: userId } }, { $addToSet: { readBy: userId } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Error al marcar notificaciones como leídas' });
  }
};
