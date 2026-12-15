import type { StatusBadgeVariant } from "@/components/portal/ui";

export const FORTALEZA_TIME_ZONE = "America/Fortaleza";

/**
 * Formats a YYYY-MM-DD date string to DD/MM/YYYY without timezone day-shift bugs.
 */
export function formatDateString(dateStr?: string | null): string {
  if (!dateStr) return "-";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

/**
 * Formats an ISO datetime string to pt-BR in America/Fortaleza.
 */
export function formatDateTimeBr(isoStr?: string | null): string {
  if (!isoStr) return "-";
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FORTALEZA_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Returns the current YYYY-MM-DD and HH:MM in America/Fortaleza.
 */
export function getFortalezaNowClient(): { date: string; time: string } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: FORTALEZA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(new Date())) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  const hour = map.hour === "24" ? "00" : (map.hour || "00").padStart(2, "0");
  const minute = (map.minute || "00").padStart(2, "0");
  return { date: `${map.year}-${map.month}-${map.day}`, time: `${hour}:${minute}` };
}

/**
 * Checks whether a YYYY-MM-DD + HH:MM pair has already passed in America/Fortaleza.
 */
export function isSlotPastClient(date: string, time: string): boolean {
  if (!date) return false;
  const now = getFortalezaNowClient();
  if (date < now.date) return true;
  if (date > now.date) return false;
  const match = /^(\d{1,2}):(\d{1,2})$/.exec((time || "").trim());
  const normalized = match
    ? `${match[1].padStart(2, "0")}:${match[2].padStart(2, "0")}`
    : time;
  return normalized <= now.time;
}

/**
 * Avoids duplicated prefixes such as "Dr(a). Dr. Roberto Santos".
 */
export function formatProfessionalName(name?: string | null): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "Profissional ASSEC";
  if (/^(dr(\(a\))?|dra)\.?\s+/i.test(trimmed)) {
    return trimmed;
  }
  return `Dr(a). ${trimmed}`;
}

export function getScheduleStatusVariant(status: string): StatusBadgeVariant {
  if (status === "Agendado" || status === "Confirmado" || status === "Reservado") {
    return "success";
  }
  if (status === "Realizado" || status === "Concluído") {
    return "info";
  }
  if (status === "Expirado") {
    return "neutral";
  }
  if (status === "Não compareceu") {
    return "warning";
  }
  if (status === "Cancelado") {
    return "danger";
  }
  return "warning";
}

export function getScheduleStatusDescription(schedule: {
  status: string;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
}): string {
  switch (schedule.status) {
    case "Agendado":
    case "Confirmado":
      return "Seu horário está confirmado. Compareça com alguns minutos de antecedência ou cancele previamente se não puder ir.";
    case "Realizado":
    case "Concluído":
      return "Atendimento concluído e confirmado pelo profissional responsável.";
    case "Expirado":
      return "A data e o horário deste atendimento já passaram sem registro de conclusão. Caso precise de um novo horário, realize uma nova solicitação.";
    case "Não compareceu":
      return "O profissional registrou ausência neste atendimento. Para remarcar, solicite um novo horário disponível.";
    case "Cancelado": {
      const origin =
        schedule.cancelledBy === "PROFESSIONAL"
          ? "pelo profissional responsável"
          : schedule.cancelledBy === "ADMIN"
          ? "pela administração"
          : "por você";
      const when = schedule.cancelledAt
        ? ` em ${formatDateTimeBr(schedule.cancelledAt)}`
        : "";
      return `Este agendamento foi cancelado ${origin}${when}.`;
    }
    default:
      return "Acompanhe o andamento da sua solicitação.";
  }
}
