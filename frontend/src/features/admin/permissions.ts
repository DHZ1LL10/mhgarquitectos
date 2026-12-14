import type { Permission, User } from "./types";

export const permissionOrder: Permission[] = [
  "dashboard.view", "clients.view", "clients.manage", "appointments.view",
  "appointments.manage", "kitchens.view", "properties.view", "properties.manage",
  "properties.publish", "projects.manage", "projects.view", "projects.publish", "appointments.manage_assigned",
];

export const permissionPresets = {
  reception: ["dashboard.view", "clients.view", "clients.manage", "appointments.view", "appointments.manage"],
  commercial: ["dashboard.view", "clients.view", "clients.manage", "appointments.view", "appointments.manage", "kitchens.view"],
  content: ["dashboard.view", "properties.view", "properties.manage", "properties.publish", "projects.view", "projects.manage", "projects.publish"],
  architect: ["dashboard.view", "appointments.view", "appointments.manage_assigned", "kitchens.view"],
  operations: ["dashboard.view", "appointments.view", "appointments.manage", "kitchens.view"],
} satisfies Record<string, Permission[]>;

export function can(user: User, permission: Permission): boolean {
  return user.role === "owner" || user.permissions.includes(permission);
}

export function normalizePermissions(values: Permission[]): Permission[] {
  const selected = new Set(values);
  if (!selected.has("clients.view")) selected.delete("clients.manage");
  if (!selected.has("appointments.view")) selected.delete("appointments.manage");
  if (!selected.has("properties.view")) {
    selected.delete("properties.manage"); selected.delete("properties.publish");
  }
  if (!selected.has("properties.manage")) selected.delete("properties.publish");
  if (!selected.has("projects.view")) { selected.delete("projects.manage"); selected.delete("projects.publish"); }
  if (!selected.has("projects.manage")) selected.delete("projects.publish");
  if (!selected.has("appointments.view")) selected.delete("appointments.manage_assigned");
  return permissionOrder.filter(permission => selected.has(permission));
}

export function secureTemporaryPassword(random = crypto.getRandomValues.bind(crypto)): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint32Array(20);
  random(bytes);
  return Array.from(bytes, value => alphabet[value % alphabet.length]).join("");
}

export function accessLabel(user: User): string {
  if (user.role === "owner") return "Propietario";
  for (const [key, permissions] of Object.entries(permissionPresets)) {
    if (user.permissions.length === permissions.length && permissions.every(permission => user.permissions.includes(permission))) {
      return key === "reception" ? "Recepción" : key === "commercial" ? "Comercial" : key === "content" ? "Contenido" : key === "architect" ? "Arquitecto" : "Operaciones";
    }
  }
  return "Personalizado";
}
