"use client";

import { Alert, Avatar, Empty, Skeleton, Space, Tag, Timeline, Typography } from "antd";
import {
  CheckCircleFilled,
  ClockCircleOutlined,
  EditOutlined,
  FileAddOutlined,
  FileDoneOutlined,
  MessageOutlined,
  RollbackOutlined,
  SendOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { plansApi } from "@/lib/api/endpoints";
import {
  formatInstant,
  historyActionLabel,
  returnSourceLabel,
  PLAN_STATUS_META,
} from "./plan-shared";

function formatHistoryValue(value: unknown): string {
  if (typeof value === "string") return value.replaceAll("_", " ");
  if (typeof value === "number") return String(value);
  if (value && typeof value === "object" && "label" in value) {
    return String((value as { label?: unknown }).label || (value as { key?: unknown }).key || "—");
  }
  return "—";
}
function historyStatus(value: any, ar: boolean) {
  if (!value) return null;
  const key = typeof value === "object" ? value.key : String(value);
  const label = formatHistoryValue(value);
  const meta = PLAN_STATUS_META[key];
  return <Tag color={meta?.color || "default"} style={{ margin: 0, fontWeight: 600 }}>{(ar ? meta?.ar : meta?.en) || label}</Tag>;
}
function formatHistoryDate(value: string, ar: boolean) {
  if (!value) return { date: "—", time: "" };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: value, time: "" };
  const locale = ar ? "ar-EG" : "en-US";
  return {
    date: new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(date),
    time: new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(date),
  };
}
function historyMeta(action: string) {
  const actionMeta: Record<string, any> = {
    plan_created: { icon: <FileAddOutlined />, color: "#2563eb", background: "#eff6ff" },
    plan_content_saved: { icon: <EditOutlined />, color: "#64748b", background: "#f1f5f9" },
    plan_submitted: { icon: <SendOutlined />, color: "#7c3aed", background: "#f5f3ff" },
    plan_approved_by_admin: { icon: <CheckCircleFilled />, color: "#16a34a", background: "#f0fdf4" },
    plan_approved_by_employee: { icon: <FileDoneOutlined />, color: "#16a34a", background: "#f0fdf4" },
    plan_returned: { icon: <RollbackOutlined />, color: "#dc2626", background: "#fef2f2" },
    plan_modification_requested: { icon: <MessageOutlined />, color: "#d97706", background: "#fffbeb" },
    plan_attention_comment: { icon: <MessageOutlined />, color: "#d97706", background: "#fffbeb" },
    plan_reopened: { icon: <EditOutlined />, color: "#2563eb", background: "#eff6ff" },
    evaluation_saved: { icon: <EditOutlined />, color: "#64748b", background: "#f1f5f9" },
    evaluation_submitted: { icon: <SendOutlined />, color: "#7c3aed", background: "#f5f3ff" },
    evaluation_completed: { icon: <FileDoneOutlined />, color: "#16a34a", background: "#f0fdf4" },
  };
  return actionMeta[action] || { icon: <ClockCircleOutlined />, color: "#64748b", background: "#f1f5f9" };
}

export function PlanHistoryPanel({
  planId,
  ar,
  enabled = true,
}: {
  planId?: number | null;
  ar: boolean;
  enabled?: boolean;
}) {
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const history = useQuery({
    queryKey: ["plans", planId, "history"],
    queryFn: () => plansApi.history(planId!),
    enabled: Boolean(planId) && enabled,
  });

  if (!planId) return null;
  if (history.isLoading) {
    return (
      <Space orientation="vertical" size={20} style={{ width: "100%" }}>
        {[0, 1, 2, 3].map((item) => (
          <Space key={item} align="start" size={12} style={{ width: "100%" }}>
            <Skeleton.Avatar active size={30} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Skeleton active title={{ width: "54%" }} paragraph={{ rows: 2, width: ["34%", "76%"] }} />
            </div>
          </Space>
        ))}
      </Space>
    );
  }
  if (history.isError) {
    return <Alert type="error" showIcon title={(history.error as Error).message} />;
  }

  const rows = (history.data || []) as any[];
  if (!rows.length) {
    return <Empty description={t("No workflow history yet.", "لا يوجد سجل سير عمل بعد.")} />;
  }

  return (
    <Timeline
      className="plan-workflow-timeline"
      mode="alternate"
      items={rows.map((event, index) => {
        const meta = historyMeta(event.action || "");
        const actor = event.actor?.name || t("System", "النظام");
        const date = formatHistoryDate(event.created_at, ar);
        const fromStatus = historyStatus(event.from, ar);
        const toStatus = historyStatus(event.to, ar);
        return {
          color: meta.color,
          icon: (
            <span style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: "50%", color: meta.color, background: meta.background, border: `1px solid ${meta.color}22`, fontSize: 15 }}>
              {meta.icon}
            </span>
          ),
          content: (
            <article key={event.id || `${event.action}-${index}`} style={{ width: "100%", minWidth: 0, padding: "14px 16px", border: "1px solid #e8edf4", borderRadius: 12, background: "#fff", boxShadow: "0 1px 2px rgba(15, 23, 42, 0.03)" }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <Typography.Text strong style={{ color: "#163366", fontSize: 14 }}>{historyActionLabel(event.action, ar)}</Typography.Text>
                <div>
                  {fromStatus && toStatus && formatHistoryValue(event.from) !== formatHistoryValue(event.to)
                    ? <Space size={6} wrap>{fromStatus}<span style={{ color: "#94a3b8" }}>→</span>{toStatus}</Space>
                    : toStatus || fromStatus}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginTop: 10 }}>
                <Space size={8}><Avatar size={26} icon={<UserOutlined />} style={{ background: "#eaf0f8", color: "#163366" }} /><Typography.Text type="secondary" style={{ fontSize: 12 }}>{actor}</Typography.Text></Space>
                <Space size={8} style={{ color: "#64748b" }}>
                  <span style={{ fontSize: 12, fontWeight: 500 }}>{date.date}</span>
                  {date.time ? <Tag variant="filled" style={{ margin: 0, color: "#475569", background: "#f1f5f9", fontVariantNumeric: "tabular-nums" }}>{date.time}</Tag> : null}
                </Space>
              </div>
              {event.plan_version != null ? <Typography.Text type="secondary" style={{ display: "block", fontSize: 11, marginTop: 8 }}>{t("Version", "الإصدار")} #{event.plan_version}</Typography.Text> : null}
              {event.return_source ? <div style={{ marginTop: 10, padding: "7px 10px", borderRadius: 8, background: "#fffbeb", color: "#92400e", fontSize: 12 }}>{returnSourceLabel(event.return_source, ar)}</div> : null}
              {event.comment ? <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginTop: 10, padding: "9px 10px", borderRadius: 8, background: "#f8fafc", color: "#475569", fontSize: 12 }}><MessageOutlined style={{ marginTop: 3 }} /><span>{event.comment}</span></div> : null}
            </article>
          ),
        };
      })}
    />
  );
}
