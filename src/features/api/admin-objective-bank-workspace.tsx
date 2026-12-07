"use client";

import { useMemo, useState } from "react";
import { App, Alert, Button, Card, Empty, Input, Popconfirm, Select, Skeleton, Space, Tag, Tooltip, Typography } from "antd";
import { DeleteOutlined, SearchOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { AppShell } from "@/components/layout/app-shell";
import { DataTable } from "@/components/ui/data-table";
import { adminApi, metaApi } from "@/lib/api/endpoints";
import { bilingual } from "./plans/plan-shared";
import type { ObjectiveBankEntry } from "@/lib/api/types";

type BankResponse = { data?: ObjectiveBankEntry[]; meta?: { current_page?: number; per_page?: number; total?: number; last_page?: number } };

export function AdminObjectiveBankWorkspace() {
  const ar = useLocale() === "ar";
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [departmentId, setDepartmentId] = useState<number | undefined>();
  const [page, setPage] = useState(1);
  const t = (en: string, arabic: string) => ar ? arabic : en;

  const categories = useQuery({ queryKey: ["meta", "objective-categories"], queryFn: metaApi.objectiveCategories });
  const bank = useQuery({
    queryKey: ["admin", "objective-bank", search, categoryId, departmentId, page],
    queryFn: () => adminApi.objectiveBank({
      "filter[search]": search || undefined,
      "filter[category_id]": categoryId,
      "filter[department_id]": departmentId,
      page,
      per_page: 20,
    }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => adminApi.deleteObjectiveBankEntry(id),
    onSuccess: async () => {
      message.success(t("Objective removed from the bank.", "تم حذف الهدف من المكتبة."));
      await qc.invalidateQueries({ queryKey: ["admin", "objective-bank"] });
    },
    onError: (error: Error) => message.error(error.message),
  });

  const response = (bank.data || {}) as BankResponse;
  const rows = Array.isArray(response.data) ? response.data : [];
  const departments = useMemo(() => {
    const values = new Map<number, string>();
    rows.forEach((row) => {
      if (row.department) values.set(row.department.id, bilingual(row.department.name, ar));
    });
    return [...values].map(([value, label]) => ({ value, label }));
  }, [rows, ar]);

  return (
    <AppShell role="admin" title={t("Objective bank", "مكتبة الأهداف")} subtitle={t("Review objectives collected from employee-approved plans.", "استعرض الأهداف التي تم جمعها من خطط الموظفين المعتمدة.")}>
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <Card size="small">
          <Space wrap style={{ width: "100%" }}>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              value={search}
              maxLength={200}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder={t("Search in English or Arabic", "ابحث بالعربية أو الإنجليزية")}
              style={{ minWidth: 240, flex: 1 }}
            />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              value={categoryId}
              onChange={(value) => { setCategoryId(value); setPage(1); }}
              placeholder={t("All categories", "كل التصنيفات")}
              style={{ minWidth: 190 }}
              options={(categories.data || []).map((category: any) => ({ value: category.id, label: bilingual(category.name, ar) }))}
            />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              value={departmentId}
              onChange={(value) => { setDepartmentId(value); setPage(1); }}
              placeholder={t("All departments", "كل الإدارات")}
              style={{ minWidth: 190 }}
              options={departments}
            />
          </Space>
        </Card>
        {bank.isError ? <Alert type="error" showIcon title={t("Could not load the objective bank.", "تعذر تحميل مكتبة الأهداف.")} description={(bank.error as Error).message} action={<Button onClick={() => bank.refetch()}>{t("Retry", "إعادة المحاولة")}</Button>} /> : null}
        {bank.isLoading ? <Card><Skeleton active paragraph={{ rows: 5 }} /></Card> : (
          <Card styles={{ body: { padding: 0 } }}>
            <DataTable<ObjectiveBankEntry>
              rowKey="id"
              loading={bank.isFetching}
              dataSource={rows}
              locale={{ emptyText: <Empty description={t("No objective bank entries found.", "لا توجد أهداف في المكتبة تطابق البحث.")} /> }}
              pagination={{
                current: page,
                pageSize: response.meta?.per_page || 20,
                total: response.meta?.total || 0,
                showSizeChanger: false,
                onChange: (nextPage) => setPage(nextPage),
              }}
              columns={[
                {
                  title: t("Objective", "الهدف"),
                  dataIndex: "text",
                  render: (value: ObjectiveBankEntry["text"]) => <Typography.Text strong>{bilingual(value, ar)}</Typography.Text>,
                },
                {
                  title: t("Category", "التصنيف"),
                  render: (_: unknown, row: ObjectiveBankEntry) => <Space wrap><span>{bilingual(row.category?.name, ar)}</span>{row.category?.active === false ? <Tag color="warning">{t("Inactive", "غير نشط")}</Tag> : null}</Space>,
                },
                {
                  title: t("Department", "الإدارة"),
                  render: (_: unknown, row: ObjectiveBankEntry) => row.department ? bilingual(row.department.name, ar) : "—",
                },
                {
                  title: t("KPIs", "مؤشرات الأداء"),
                  render: (_: unknown, row: ObjectiveBankEntry) => {
                    const kpis = row.kpis || [];
                    return (
                      <Tooltip
                        placement="top"
                        title={
                          <Space orientation="vertical" size={6}>
                            {kpis.length ? kpis.map((kpi) => (
                              <div key={kpi.id}>
                                <Typography.Text strong style={{ color: "inherit" }}>{bilingual(kpi.name, ar)}</Typography.Text>
                                <div>{t("Type", "النوع")}: {String(kpi.measurement_type || "—").replaceAll("_", " ")}</div>
                                <div>{t("Unit", "الوحدة")}: {kpi.unit || "—"}</div>
                                <div>{t("Target", "المستهدف")}: {kpi.target ?? "—"}</div>
                                <div>{t("Direction", "الاتجاه")}: {kpi.direction === "lower" ? t("Lower is better", "الأقل أفضل") : t("Higher is better", "الأعلى أفضل")}</div>
                              </div>
                            )) : t("No KPIs", "لا توجد مؤشرات أداء")}
                          </Space>
                        }
                      >
                        <Tag style={{ cursor: "help" }}>{kpis.length}</Tag>
                      </Tooltip>
                    );
                  },
                },
                {
                  title: t("Actions", "الإجراءات"),
                  align: ar ? "left" : "right",
                  render: (_: unknown, row: ObjectiveBankEntry) => (
                    <Popconfirm
                      title={t("Delete this objective bank entry?", "حذف الهدف من المكتبة؟")}
                      description={t("This deletion is permanent. It may be added again when a plan containing it is approved.", "هذا الحذف نهائي. قد تتم إضافة الهدف مرة أخرى عند اعتماد خطة تحتوي عليه.")}
                      okText={t("Delete permanently", "حذف نهائياً")}
                      cancelText={t("Cancel", "إلغاء")}
                      okButtonProps={{ danger: true, loading: remove.isPending }}
                      onConfirm={() => remove.mutate(row.id)}
                    >
                      <Button danger type="text" icon={<DeleteOutlined />}>{t("Delete", "حذف")}</Button>
                    </Popconfirm>
                  ),
                },
              ]}
            />
          </Card>
        )}
      </Space>
    </AppShell>
  );
}
