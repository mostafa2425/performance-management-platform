"use client";

import { DataTable } from "@/components/ui/data-table";
import { AppShell } from "@/components/layout/app-shell";
import { adminApi } from "@/lib/api/endpoints";
import { useAuthSession } from "@/lib/auth/session";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Input, Modal, Space, Tag, Typography, message } from "antd";
import { ReloadOutlined, SearchOutlined, SafetyCertificateOutlined, UserDeleteOutlined, UserAddOutlined } from "@ant-design/icons";
import { useMemo, useState } from "react";
import { useLocale } from "next-intl";

type AdminUser = {
  id: string | number;
  name: string;
  email: string;
  isAdmin: boolean;
  source: Record<string, any>;
};

function recordsFrom(payload: any): Record<string, any>[] {
  if (Array.isArray(payload)) return payload;
  const data = payload?.data ?? payload;
  if (Array.isArray(data)) return data;
  for (const key of ["admins", "users", "items", "results"]) {
    if (Array.isArray(data?.[key])) return data[key];
  }
  if (data && typeof data === "object" && (data.id != null || data.user_id != null || data.user?.id != null)) {
    return [data];
  }
  return [];
}

function mapAdminUser(record: Record<string, any>): AdminUser | null {
  // Do not treat key/value configuration records (especially secrets) as users.
  const id = record.id ?? record.user_id ?? record.user?.id ?? record.employee?.user_id;
  if (id == null || String(id).trim() === "") return null;

  const name =
    record.full_name ??
    record.name ??
    record.user?.name ??
    record.user?.full_name ??
    record.employee?.full_name ??
    record.email ??
    record.user?.email ??
    `User #${id}`;
  const email = record.email ?? record.user?.email ?? record.employee?.email ?? "";
  const explicitAdmin =
    record.is_admin ??
    record.admin ??
    record.admin_granted ??
    record.roles?.admin ??
    record.user?.roles?.admin;

  return {
    id,
    name: String(name),
    email: String(email),
    // /admin/admins is an admin directory. If the API also returns all users,
    // explicit role flags identify users who can be granted admin access.
    isAdmin: explicitAdmin == null ? true : Boolean(explicitAdmin),
    source: record,
  };
}

export default function AdminUsersWorkspace() {
  const ar = useLocale() === "ar";
  const { user: currentUser } = useAuthSession();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [msg, contextHolder] = message.useMessage();
  const query = useQuery({
    queryKey: ["admin", "admins"],
    queryFn: adminApi.admins,
  });

  const grantMutation = useMutation({
    mutationFn: (id: string | number) => adminApi.grantAdmin(id as number),
    onSuccess: async () => {
      msg.success(ar ? "تم منح صلاحية المسؤول بنجاح" : "Admin access granted successfully");
      await queryClient.invalidateQueries({ queryKey: ["admin", "admins"] });
    },
    onError: (error: Error) => msg.error(error.message || (ar ? "تعذر منح الصلاحية" : "Could not grant admin access")),
  });
  const revokeMutation = useMutation({
    mutationFn: (id: string | number) => adminApi.revokeAdmin(id as number),
    onSuccess: async () => {
      msg.success(ar ? "تم إلغاء صلاحية المسؤول بنجاح" : "Admin access revoked successfully");
      await queryClient.invalidateQueries({ queryKey: ["admin", "admins"] });
    },
    onError: (error: Error) => msg.error(error.message || (ar ? "تعذر إلغاء الصلاحية" : "Could not revoke admin access")),
  });

  const raw = query.data as any;
  const rows = useMemo(
    () => recordsFrom(raw).map(mapAdminUser).filter((row): row is AdminUser => row !== null),
    [raw],
  );
  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return rows;
    return rows.filter((row) => `${row.name} ${row.email} ${row.id}`.toLocaleLowerCase().includes(term));
  }, [rows, search]);

  const isUnrecognizedResponse =
    !query.isLoading &&
    !query.isError &&
    raw != null &&
    rows.length === 0 &&
    !Array.isArray(raw?.data) &&
    !Array.isArray(raw?.data?.admins) &&
    !Array.isArray(raw?.data?.users) &&
    !Array.isArray(raw?.admins) &&
    !Array.isArray(raw?.users);

  const confirmChange = (record: AdminUser) => {
    const grant = !record.isAdmin;
    Modal.confirm({
      title: grant
        ? (ar ? "منح صلاحية المسؤول" : "Grant admin access")
        : (ar ? "إلغاء صلاحية المسؤول" : "Revoke admin access"),
      content: grant
        ? (ar ? `هل تريد منح صلاحية المسؤول إلى ${record.name}؟` : `Grant admin access to ${record.name}?`)
        : (ar ? `هل تريد إلغاء صلاحية المسؤول من ${record.name}؟ لن يتم حذف حساب المستخدم.` : `Revoke admin access from ${record.name}? The user account will not be deleted.`),
      okText: grant ? (ar ? "منح الصلاحية" : "Grant access") : (ar ? "إلغاء الصلاحية" : "Revoke access"),
      cancelText: ar ? "إلغاء" : "Cancel",
      okButtonProps: { danger: !grant, style: { height: 42, boxShadow: "none" } },
      cancelButtonProps: { style: { height: 42, boxShadow: "none" } },
      onOk: () => (grant ? grantMutation.mutateAsync(record.id) : revokeMutation.mutateAsync(record.id)),
    });
  };

  const t = (en: string, arabic: string) => ar ? arabic : en;
  const busy = grantMutation.isPending || revokeMutation.isPending;

  return (
    <AppShell
      role="admin"
      title={t("Users as Employees", "المستخدمون كموظفين")}
      subtitle={t("Manage administrator access for platform users.", "إدارة صلاحيات المسؤولين لمستخدمي المنصة.")}
    >
      {contextHolder}
      <Card styles={{ body: { padding: 18 } }}>
        <Space orientation="vertical" size={14} style={{ width: "100%" }}>
          <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
            <div>
              <Typography.Title level={5} style={{ margin: 0 }}>
                {t("User access", "صلاحيات المستخدمين")}
              </Typography.Title>
              <Typography.Text type="secondary">
                {t("Grant or revoke admin access without deleting user accounts.", "يمكنك منح أو إلغاء صلاحية المسؤول دون حذف حساب المستخدم.")}
              </Typography.Text>
            </div>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => query.refetch()}
              loading={query.isFetching}
              style={{ height: 42, boxShadow: "none" }}
            >
              {t("Refresh", "تحديث")}
            </Button>
          </Space>

          <Input
            allowClear
            prefix={<SearchOutlined />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("Search by name, email or user ID", "ابحث بالاسم أو البريد الإلكتروني أو رقم المستخدم")}
            style={{ height: 42, maxWidth: 460 }}
          />

          {query.isError ? (
            <Alert type="error" showIcon title={t("Unable to load users", "تعذر تحميل المستخدمين")} description={(query.error as Error).message} />
          ) : isUnrecognizedResponse ? (
            <Alert
              type="warning"
              showIcon
              title={t("Unexpected API response", "استجابة API غير متوقعة")}
              description={t(
                "The response does not contain recognizable user records with an ID. Configuration key/value records are intentionally not displayed. Please share the actual /admin/admins response so the mapping can be aligned.",
                "الاستجابة لا تحتوي على سجلات مستخدمين معرّفة برقم مستخدم. لن يتم عرض سجلات الإعدادات أو القيم السرية. يرجى مشاركة الاستجابة الفعلية من /admin/admins لضبط ربط البيانات.",
              )}
            />
          ) : (
            <DataTable<AdminUser>
              rowKey="id"
              loading={query.isLoading}
              dataSource={filteredRows}
              pagination={filteredRows.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
              scroll={{ x: 720 }}
              locale={{ emptyText: query.isLoading ? " " : t("No users found", "لا يوجد مستخدمون") }}
              columns={[
                {
                  title: t("User", "المستخدم"),
                  dataIndex: "name",
                  render: (_: unknown, record: AdminUser) => (
                    <Space orientation="vertical" size={0}>
                      <Typography.Text strong>{record.name}</Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {record.email || t("Email not provided", "لم يتم توفير البريد الإلكتروني")}
                      </Typography.Text>
                    </Space>
                  ),
                },
                {
                  title: t("User ID", "رقم المستخدم"),
                  dataIndex: "id",
                  width: 130,
                },
                {
                  title: t("Admin access", "صلاحية المسؤول"),
                  dataIndex: "isAdmin",
                  width: 160,
                  render: (enabled: boolean) => (
                    <Tag color={enabled ? "success" : "default"} icon={enabled ? <SafetyCertificateOutlined /> : undefined}>
                      {enabled ? t("Admin", "مسؤول") : t("Standard user", "مستخدم")}
                    </Tag>
                  ),
                },
                {
                  title: t("Actions", "الإجراءات"),
                  key: "actions",
                  width: 190,
                  align: "end",
                  render: (_: unknown, record: AdminUser) => {
                    const isSelf = String(currentUser?.id) === String(record.id);
                    const cannotRevokeSelf = record.isAdmin && isSelf;
                    return record.isAdmin ? (
                      <Button
                        danger
                        icon={<UserDeleteOutlined />}
                        disabled={busy || cannotRevokeSelf}
                        title={cannotRevokeSelf ? t("You cannot revoke your own admin access here", "لا يمكنك إلغاء صلاحية المسؤول الخاصة بك من هنا") : undefined}
                        onClick={() => confirmChange(record)}
                        style={{ height: 34, boxShadow: "none" }}
                      >
                        {t("Revoke admin", "إلغاء المسؤول")}
                      </Button>
                    ) : (
                      <Button
                        type="primary"
                        icon={<UserAddOutlined />}
                        disabled={busy}
                        onClick={() => confirmChange(record)}
                        style={{ height: 34, boxShadow: "none", background: "#163366" }}
                      >
                        {t("Make admin", "تعيين كمسؤول")}
                      </Button>
                    );
                  },
                },
              ]}
            />
          )}
        </Space>
      </Card>
    </AppShell>
  );
}
