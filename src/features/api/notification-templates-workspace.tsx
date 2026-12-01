"use client";
import { useState } from "react";
import { Alert, Card, Empty, List, Skeleton } from "antd";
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
              renderItem={(item) => (
                <List.Item
                  onClick={() => setSelected(item.code)}
                  style={{
                    cursor: "pointer",
                    background:
                      activeCode === item.code
                        ? "rgba(22,51,102,.06)"
                        : undefined,
                    padding: 12,
                  }}
                >
                  <List.Item.Meta
                    title={
                      <span>
                        {item.code} · {displayName(item)}
                      </span>
                    }
                    description={item.recipient}
                  />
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
