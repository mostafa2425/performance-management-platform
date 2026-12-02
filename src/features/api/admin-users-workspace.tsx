"use client";

import { AppShell } from "@/components/layout/app-shell";
import { DataTable } from "@/components/ui/data-table";
import { adminApi, employeesApi } from "@/lib/api/endpoints";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Input, Modal, Select, Space, Tag, Typography, message } from "antd";
import { SearchOutlined, UserAddOutlined, UserDeleteOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { useMemo, useState } from "react";
import { useLocale } from "next-intl";

type UserRecord = {
  id: string | number;
  name: string;
  email: string;
  canLogIn?: boolean;
  isAdmin: boolean;
};

function recordsFrom(payload: any): Record<string, any>[] {
  if (Array.isArray(payload)) return payload;
  const data = payload?.data ?? payload;
  if (Array.isArray(data)) return data;
  for (const key of ["admins", "users", "employees", "items", "results"]) {
    if (Array.isArray(data?.[key])) return data[key];
  }
  return [];
}

function mapAdmin(record: Record<string, any>): UserRecord | null {
  const id = record.user_id ?? record.user?.id ?? record.id;
  if (id == null || String(id).trim() === "") return null;
  const name = record.full_name ?? record.name ?? record.user?.full_name ?? record.user?.name ?? record.employee?.full_name ?? record.email ?? record.user?.email ?? `User #${id}`;
  const email = record.email ?? record.user?.email ?? record.employee?.email ?? "";
  const canLogIn = record.can_log_in ?? record.user?.can_log_in ?? record.employee?.can_log_in;
  return {
    id,
    name: String(name),
    email: String(email),
    canLogIn: typeof canLogIn === "boolean" ? canLogIn : undefined,
    isAdmin: true,
  };
}

function mapEmployee(record: Record<string, any>): UserRecord | null {
  const id = record.user_id ?? record.user?.id ?? record.id;
  if (id == null || String(id).trim() === "") return null;
  const canLogIn = record.can_log_in ?? record.user?.can_log_in;
  if (canLogIn === false) return null;
  return {
    id,
    name: String(record.full_name ?? record.name ?? record.user?.name ?? record.email ?? `User #${id}`),
    email: String(record.email ?? record.user?.email ?? ""),
    canLogIn: typeof canLogIn === "boolean" ? canLogIn : undefined,
    isAdmin: false,
  };
}

export default function AdminUsersWorkspace() {
  const ar = useLocale() === "ar";
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<UserRecord | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | number>();
  const [msg, contextHolder] = message.useMessage();
  const t = (en: string, arabic: string) => ar ? arabic : en;

  const adminsQuery = useQuery({
    queryKey: ["admin", "admins"],
    queryFn: adminApi.admins,
  });
  const employeesQuery = useQuery({
    queryKey: ["admin", "users", "employee-options"],
    queryFn: () => employeesApi.list({ per_page: 500 }),
    enabled: addModalOpen,
  });

  const adminRows = useMemo(
    () => recordsFrom(adminsQuery.data).map(mapAdmin).filter((row): row is UserRecord => row !== null),
    [adminsQuery.data],
  );
  const adminIds = useMemo(() => new Set(adminRows.map((row) => String(row.id))), [adminRows]);

  const employeeOptions = useMemo(() => {
    return recordsFrom(employeesQuery.data)
      .map(mapEmployee)
      .filter((row): row is UserRecord => row !== null && !adminIds.has(String(row.id)))
      .map((row) => ({
        value: row.id,
        label: row.email ? `${row.name} · ${row.email}` : row.name,
      }));
  }, [employeesQuery.data, adminIds]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return adminRows;
    return adminRows.filter((row) => `${row.id} ${row.name} ${row.email}`.toLocaleLowerCase().includes(term));
  }, [adminRows, search]);

  const grantMutation = useMutation({
    mutationFn: (id: string | number) => adminApi.grantAdmin(id),
    onSuccess: async () => {
      setAddModalOpen(false);
      setSelectedEmployeeId(undefined);
      msg.success(t("Successfully added", "تمت الإضافة بنجاح"));
      await queryClient.invalidateQueries({ queryKey: ["admin", "admins"] });
    },
    onError: (error: Error) => msg.error(error.message || t("Could not add admin", "تعذرت إضافة المسؤول")),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string | number) => adminApi.revokeAdmin(id),
    onSuccess: async () => {
      setRevokeTarget(null);
      msg.success(t("Admin access revoked successfully", "تم إلغاء صلاحية المسؤول بنجاح"));
      await queryClient.invalidateQueries({ queryKey: ["admin", "admins"] });
    },
    onError: (error: Error) => msg.error(error.message || t("Could not revoke admin access", "تعذر إلغاء صلاحية المسؤول")),
  });

  const confirmRevoke = (record: UserRecord) => setRevokeTarget(record);

  const busy = grantMutation.isPending || revokeMutation.isPending;
  const responseHasNoUsers =
    !adminsQuery.isLoading &&
    !adminsQuery.isError &&
    adminsQuery.data != null &&
    adminRows.length === 0;

  return (
    <AppShell role="admin" title={t("Users Management", "إدارة المستخدمين")}>
      {contextHolder}
      <Card styles={{ body: { padding: 16 } }}>
        <Space orientation="vertical" size={14} style={{ width: "100%" }}>
          <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("Search users", "ابحث عن مستخدم")}
              style={{ height: 42, maxWidth: 420 }}
            />
            <Button
              type="primary"
              icon={<UserAddOutlined />}
              onClick={() => setAddModalOpen(true)}
              style={{ height: 42, boxShadow: "none", background: "#163366" }}
            >
              {t("Add admin", "إضافة مسؤول")}
            </Button>
          </Space>

          {adminsQuery.isError ? (
            <Alert type="error" showIcon title={t("Unable to load admins", "تعذر تحميل المسؤولين")} description={(adminsQuery.error as Error).message} />
          ) : responseHasNoUsers ? (
            <Alert type="info" showIcon title={t("No admins found", "لا يوجد مسؤولون")} />
          ) : (
            <DataTable<UserRecord>
              rowKey="id"
              loading={adminsQuery.isLoading}
              dataSource={filteredRows}
              pagination={filteredRows.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
              scroll={{ x: 680 }}
              locale={{ emptyText: t("No users found", "لا يوجد مستخدمون") }}
              columns={[
                {
                  title: t("User ID", "رقم المستخدم"),
                  dataIndex: "id",
                  width: 110,
                },
                {
                  title: t("User", "المستخدم"),
                  dataIndex: "name",
                  render: (_: unknown, record: UserRecord) => (
                    <Space orientation="vertical" size={0}>
                      <Typography.Text strong>{record.name}</Typography.Text>
                      {record.email ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>{record.email}</Typography.Text> : null}
                    </Space>
                  ),
                },
                {
                  title: "can_log_in",
                  dataIndex: "canLogIn",
                  width: 130,
                  render: (enabled?: boolean) => enabled == null
                    ? "—"
                    : <Tag color={enabled ? "success" : "default"}>{enabled ? t("Yes", "نعم") : t("No", "لا")}</Tag>,
                },
                {
                  title: t("Admin access", "صلاحية المسؤول"),
                  width: 140,
                  render: () => <Tag color="success" icon={<SafetyCertificateOutlined />}>{t("Admin", "مسؤول")}</Tag>,
                },
                {
                  title: t("Actions", "الإجراءات"),
                  key: "actions",
                  width: 150,
                  align: "right",
                  render: (_: unknown, record: UserRecord) => (
                    <Button
                      danger
                      icon={<UserDeleteOutlined />}
                      disabled={busy}
                      onClick={() => confirmRevoke(record)}
                      style={{ height: 34, boxShadow: "none" }}
                    >
                      {t("Revoke admin", "إلغاء المسؤول")}
                    </Button>
                  ),
                },
              ]}
            />
          )}
        </Space>
      </Card>


      <Modal
        title={t("Revoke admin access?", "إلغاء صلاحية المسؤول؟")}
        open={revokeTarget !== null}
        onCancel={() => {
          if (revokeMutation.isPending) return;
          setRevokeTarget(null);
        }}
        onOk={() => {
          if (revokeTarget) revokeMutation.mutate(revokeTarget.id);
        }}
        okText={t("Revoke admin", "إلغاء الصلاحية")}
        cancelText={t("Cancel", "إلغاء")}
        okButtonProps={{ danger: true, loading: revokeMutation.isPending, style: { height: 42, boxShadow: "none" } }}
        cancelButtonProps={{ disabled: revokeMutation.isPending, style: { height: 42, boxShadow: "none" } }}
        closable={!revokeMutation.isPending}
        mask={{ closable: !revokeMutation.isPending }}
        destroyOnHidden
      >
        {revokeTarget
          ? t(
              `Revoke admin access from ${revokeTarget.name}? The user account will not be deleted.`,
              `هل تريد إلغاء صلاحية المسؤول من ${revokeTarget.name}؟ لن يتم حذف حساب المستخدم.`,
            )
          : null}
      </Modal>

      <Modal
        title={t("Add admin", "إضافة مسؤول")}
        open={addModalOpen}
        onCancel={() => {
          if (grantMutation.isPending) return;
          setAddModalOpen(false);
          setSelectedEmployeeId(undefined);
        }}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              setAddModalOpen(false);
              setSelectedEmployeeId(undefined);
            }}
            disabled={grantMutation.isPending}
            style={{ height: 42, boxShadow: "none" }}
          >
            {t("Cancel", "إلغاء")}
          </Button>,
          <Button
            key="submit"
            type="primary"
            icon={<UserAddOutlined />}
            loading={grantMutation.isPending}
            disabled={selectedEmployeeId == null}
            onClick={() => selectedEmployeeId != null && grantMutation.mutate(selectedEmployeeId)}
            style={{ height: 42, boxShadow: "none", background: "#163366" }}
          >
            {t("Submit", "إضافة")}
          </Button>,
        ]}
        destroyOnHidden
      >
        <Select
          showSearch
          allowClear
          optionFilterProp="label"
          value={selectedEmployeeId}
          onChange={setSelectedEmployeeId}
          loading={employeesQuery.isLoading}
          options={employeeOptions}
          placeholder={t("Select an employee", "اختر موظفاً")}
          style={{ width: "100%", height: 42 }}
          notFoundContent={employeesQuery.isError
            ? t("Could not load employees", "تعذر تحميل الموظفين")
            : t("No available employees", "لا يوجد موظفون متاحون")}
        />
        {employeesQuery.isError && (
          <Alert style={{ marginTop: 12 }} type="error" showIcon title={t("Unable to load employees", "تعذر تحميل الموظفين")} description={(employeesQuery.error as Error).message} />
        )}
      </Modal>
    </AppShell>
  );
}
