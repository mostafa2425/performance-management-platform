"use client";

import { DataTable } from "@/components/ui/data-table";

import { useMemo, useState } from "react";
import {
  Alert,
  App,
  Empty,
  Button,
  Card,
  Col,
  Dropdown,
  Input,
  Row,
  Select,
  Skeleton,
  Tag,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  MoreOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { cyclesApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/query-hooks";
import { CycleStatusTag, CycleYearTag } from "./cycle-status-tag";
import { bilingual, stageLabel } from "./shared";

export function CycleList() {
  const t = useTranslations("PerformanceCycles");
  const locale = useLocale();
  const ar = locale === "ar";
  const router = useRouter();
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [year, setYear] = useState<number | undefined>();
  const [status, setStatus] = useState<string | undefined>();

  const params = useMemo(() => {
    const p: Record<string, unknown> = { per_page: 100 };
    if (status) p["filter[status]"] = status;
    if (year) p["filter[performance_year]"] = year;
    return p;
  }, [status, year]);

  const cycles = useQuery({
    queryKey: [...queryKeys.adminCycles, "list", params],
    queryFn: () => cyclesApi.adminList(params),
  });

  const allCycles = useQuery({
    queryKey: [...queryKeys.adminCycles, "list", "years"],
    queryFn: () => cyclesApi.adminList({ per_page: 100 }),
  });

  const remove = useMutation({
    mutationFn: (id: number | string) => cyclesApi.remove(id),
    onSuccess: async () => {
      message.success(t("toast.deleted"));
      await qc.invalidateQueries({ queryKey: queryKeys.adminCycles });
    },
    onError: (error: Error) => message.error(error.message),
  });

  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    for (const c of ((allCycles.data as any)?.data || []) as any[]) {
      if (c.performance_year != null) years.add(Number(c.performance_year));
    }
    return Array.from(years)
      .sort((a, b) => b - a)
      .map((y) => ({ value: y, label: String(y) }));
  }, [allCycles.data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const data = ((cycles.data as any)?.data || []) as any[];
    if (!q) return data;
    return data.filter((c) => {
      const name = c.name;
      const text =
        typeof name === "object" && name
          ? `${name.en || ""} ${name.ar || ""}`
          : String(name || "");
      return text.toLowerCase().includes(q);
    });
  }, [cycles.data, search]);

  const hasFilters = Boolean(search.trim() || year || status);
  const detailPath = (id: number | string) => `/${locale}/admin/performance-cycles/${id}`;
  const editPath = (id: number | string) => `/${locale}/admin/performance-cycles/${id}/edit`;

  const confirmDelete = (record: any) => {
    modal.confirm({
      title: t("confirm.deleteDraft"),
      okText: t("actions.deleteDraft"),
      okButtonProps: { danger: true },
      cancelText: t("actions.cancel"),
      onOk: () => remove.mutateAsync(record.id),
    });
  };

  return (
    <Card
      style={{ borderRadius: 14, minHeight: 360, borderColor: "#e2e8f0" }}
      styles={{ body: { minHeight: 320, padding: 20 } }}
      extra={
        <Link href={`/${locale}/admin/performance-cycles/new`}>
          <Button type="primary" icon={<PlusOutlined />} style={{ height: 42 }}>
            {t("actions.createCycle")}
          </Button>
        </Link>
      }
    >
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col xs={24} md={10}>
          <Input.Search
            allowClear
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("filters.search")}
          />
        </Col>
        <Col xs={12} md={5}>
          <Select
            allowClear
            style={{ width: "100%" }}
            value={year}
            onChange={(v) => setYear(v)}
            options={yearOptions}
            placeholder={t("filters.allYears")}
          />
        </Col>
        <Col xs={12} md={5}>
          <Select
            allowClear
            style={{ width: "100%" }}
            value={status}
            onChange={(v) => setStatus(v)}
            options={(["draft", "active", "closed"] as const).map((s) => ({
              value: s,
              label: t(`status.${s}`),
            }))}
            placeholder={t("filters.allStatuses")}
          />
        </Col>
        <Col xs={24} md={4}>
          <Button
            block
            disabled={!search && !year && !status}
            onClick={() => {
              setSearch("");
              setYear(undefined);
              setStatus(undefined);
            }}
          >
            {t("actions.resetFilters")}
          </Button>
        </Col>
      </Row>
      {cycles.isLoading ? (
        <div style={{ minHeight: 280, padding: "28px 8px" }}>
          <Skeleton active paragraph={{ rows: 5 }} />
          <div style={{ display: "grid", gap: 12, marginTop: 24 }}>
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} active title={false} paragraph={{ rows: 1, width: ["96%", "88%", "92%", "84%"][index] }} />
            ))}
          </div>
        </div>
      ) : cycles.isError ? (
        <div style={{ minHeight: 260, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Alert
            type="error"
            showIcon
            title={ar ? "تعذر تحميل دورات الأداء" : "Unable to load performance cycles"}
            description={(cycles.error as Error).message}
            action={<Button size="small" onClick={() => cycles.refetch()} loading={cycles.isFetching}>{ar ? "إعادة المحاولة" : "Try again"}</Button>}
            style={{ width: "100%", maxWidth: 560 }}
          />
        </div>
      ) : rows.length === 0 ? (
        <div style={{ minHeight: 280, display: "flex", alignItems: "center", justifyContent: "center", padding: "28px 16px" }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <div style={{ maxWidth: 420, margin: "0 auto" }}>
                <div style={{ fontSize: 16, fontWeight: 600, color: "#1e293b", marginBottom: 6 }}>
                  {hasFilters
                    ? (ar ? "لا توجد نتائج مطابقة" : "No matching performance cycles")
                    : (ar ? "لم يتم إنشاء دورات أداء بعد" : "No performance cycles yet")}
                </div>
                <div style={{ color: "#64748b", lineHeight: 1.7 }}>
                  {hasFilters
                    ? (ar ? "جرّب تغيير عوامل البحث أو أعد ضبط الفلاتر لعرض جميع الدورات." : "Try adjusting your search or filters, or reset them to see all cycles.")
                    : (ar ? "ابدأ بإنشاء دورة الأداء الأولى لتحديد السنة والفترة ومراحل التقييم ونطاق الموظفين." : "Create your first performance cycle to define the year, dates, evaluation stages and employee scope.")}
                </div>
              </div>
            }
            style={{ margin: 0 }}
          >
            {hasFilters ? (
              <Button onClick={() => { setSearch(""); setYear(undefined); setStatus(undefined); }}>
                {t("actions.resetFilters")}
              </Button>
            ) : (
              <Link href={`/${locale}/admin/performance-cycles/new`}>
                <Button type="primary" icon={<PlusOutlined />} style={{ height: 42 }}>
                  {t("actions.createCycle")}
                </Button>
              </Link>
            )}
          </Empty>
        </div>
      ) : (
        <DataTable
          rowKey="id"
          dataSource={rows}
          pagination={rows.length > 10 ? { pageSize: 10 } : false}
          scroll={{ x: "max-content" }}
          onRow={(record: any) => ({
            onClick: () => router.push(detailPath(record.id)),
            style: { cursor: "pointer" },
          })}
          columns={[
            {
              title: t("fields.cycle"),
              render: (_: unknown, r: any) => bilingual(r.name, ar),
            },
            {
              title: t("fields.year"),
              dataIndex: "performance_year",
              width: 100,
              render: (y: number) => <CycleYearTag year={y} />,
            },
            {
              title: ar ? "تاريخ البداية" : "Start date",
              dataIndex: "start_date",
              render: (v: string) => v || "—",
            },
            {
              title: ar ? "تاريخ النهاية" : "End date",
              dataIndex: "end_date",
              render: (v: string) => v || "—",
            },
            {
              title: t("fields.status"),
              dataIndex: "status",
              width: 110,
              render: (v: string) => <CycleStatusTag status={v} />,
            },
            {
              title: ar ? "المرحلة الحالية" : "Current stage",
              dataIndex: "current_stage",
              width: 190,
              render: (value: string) => {
                if (!value) return "—";
                const stageColors: Record<string, string> = {
                  goal_setting: "blue",
                  employee_review: "purple",
                  active_performance: "cyan",
                  manager_evaluation: "gold",
                  admin_final_review: "green",
                };
                return (
                  <Tag color={stageColors[value] || "default"} style={{ margin: 0, fontWeight: 500 }}>
                    {stageLabel(t, value)}
                  </Tag>
                );
              },
            },
            {
              title: t("fields.action"),
              width: 72,
              align: "center",
              render: (_: unknown, r: any) => {
                const isDraft = r.status === "draft";
                const canEdit = isDraft || r.status === "active";
                return (
                  <Dropdown
                    trigger={["click"]}
                    menu={{
                      items: [
                        {
                          key: "view",
                          icon: <EyeOutlined />,
                          label: t("actions.viewDetails"),
                          onClick: () => router.push(detailPath(r.id)),
                        },
                        ...(canEdit
                          ? [
                              {
                                key: "edit",
                                icon: <EditOutlined />,
                                label: t("actions.editCycle"),
                                onClick: () => router.push(editPath(r.id)),
                              },
                            ]
                          : []),
                        ...(isDraft
                          ? [
                              { type: "divider" as const },
                              {
                                key: "delete",
                                icon: <DeleteOutlined />,
                                danger: true,
                                label: t("actions.deleteDraft"),
                                onClick: () => confirmDelete(r),
                              },
                            ]
                          : []),
                      ],
                    }}
                  >
                    <Button
                      type="text"
                      icon={<MoreOutlined />}
                      aria-label={t("fields.action")}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </Dropdown>
                );
              },
            },
          ]}
        />
      )}
    </Card>
  );
}
