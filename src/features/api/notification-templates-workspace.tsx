"use client";
import { useState } from "react";
import { Alert, Button, Card, Empty, List, Skeleton } from "antd";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/query-hooks";
import { useLocale } from "next-intl";
import {
  TemplateForm,
  type NotificationTemplate as Template,
} from "./notification-templates/template-form";

export function ApiNotificationTemplatesWorkspace() {
  const locale = useLocale();
  const ar = locale === "ar";
  const list = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: adminApi.notificationTemplates,
  });
  const templates = (list.data || []) as Template[];
  const [selected, setSelected] = useState<string>("");
  const activeCode = selected || templates[0]?.code || "";
  const detail = useQuery({
    queryKey: ["admin", "notification-template", activeCode],
    queryFn: () => adminApi.notificationTemplate(activeCode),
    enabled: Boolean(activeCode),
  });
  const current = detail.data as Template | undefined;
  const displayName = (x: Template) =>
    typeof x.name === "string"
      ? x.name
      : (ar ? x.name?.ar : x.name?.en) || x.code;
  return (
    <div className="template-workspace">
      <div className="notification-hero">
        <div>
          <span>✦ {ar ? "إعدادات النظام" : "SYSTEM CONFIGURATION"}</span>
          <h2>{ar ? "قوالب الإشعارات" : "Notification templates"}</h2>
          <p>
            {ar
              ? "إدارة محتوى رسائل البريد الإلكتروني ثنائية اللغة من الخادم."
              : "Manage bilingual notification email content from the backend."}
          </p>
        </div>
        <div className="notification-hero-count">
          <strong>{templates.length}</strong>
          <span>{ar ? "قالب" : "Templates"}</span>
        </div>
      </div>
      {list.isLoading ? (
        <Skeleton active />
      ) : list.isError ? (
        <Alert type="error" showIcon title={(list.error as Error).message} />
      ) : templates.length === 0 ? (
        <Empty description={ar ? "لا توجد قوالب" : "No templates found"} />
      ) : (
        <div className="template-layout">
          <Card className="template-index" title={ar ? "القوالب" : "Templates"}>
            <List
              dataSource={templates}
              rowKey="code"
              renderItem={(item) => (
                <List.Item style={{ padding: 0, border: 0 }}>
                  <Button
                    type="text"
                    block
                    onClick={() => setSelected(item.code)}
                    aria-pressed={activeCode === item.code}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-start",
                      height: "auto",
                      gap: 4,
                      padding: 12,
                      textAlign: "start",
                      background:
                        activeCode === item.code
                          ? "rgba(22,51,102,.06)"
                          : "transparent",
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>
                      {item.code} · {displayName(item)}
                    </span>
                    <span style={{ color: "var(--ant-color-text-secondary)", fontSize: 12 }}>
                      {item.recipient}
                    </span>
                  </Button>
                </List.Item>
              )}
            />
          </Card>
          <Card
            className="template-editor"
            title={
              current ? `${current.code} · ${displayName(current)}` : activeCode
            }
          >
            {detail.isLoading ? (
              <Skeleton active />
            ) : detail.isError ? (
              <Alert type="error" title={(detail.error as Error).message} />
            ) : (
              current && <TemplateForm key={current.code} template={current} />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
