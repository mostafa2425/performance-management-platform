"use client";

import { DataTable } from "@/components/ui/data-table";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import {
  Alert,
  App,
  Avatar,
  Button,
  Card,
  Col,
  Empty,
  Dropdown,
  Row,
  Select,
  Space,
  Tag,
  TeamOutlined,
  Typography,
} from "antd";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircleFilled, MoreOutlined } from "@ant-design/icons";
import { cyclesApi, plansApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/query-hooks";
import { AppShell } from "@/components/layout/app-shell";
import { usePerformanceCycle } from "@/features/performance-cycles/performance-cycle-provider";
import { ApiRequestError } from "@/lib/api/client";
import type { Plan } from "@/lib/api/types";
import { PlanActionModal } from "./plans/plan-action-modal";
import {
  planStatusTag,
  resolveActionLabel,
  workflowActions,
  type PlanMode,
} from "./plans/plan-shared";

function ActionButtons({
  actions,
  ar,
  plan,
  onAction,
}: {
  actions: string[];
  ar: boolean;
  plan?: { status?: { key?: string } | null } | null;
  onAction: (action: string) => void;
}) {
  const items = workflowActions(actions);
  if (!items.length) return <span>—</span>;
  return (
    <Space wrap size={[6, 6]} onClick={(e) => e.stopPropagation()}>
      {items.map((action) => (
        <Button
          key={action}
          size="small"
          type={["approve", "submit", "employee_approve"].includes(action) ? "primary" : "default"}
          className={["approve", "employee_approve"].includes(action) ? "pmp-approve-button" : undefined}
          icon={["approve", "employee_approve"].includes(action) ? <CheckCircleFilled /> : undefined}
          danger={action === "return" || action === "delete"}
          onClick={() => onAction(action)}
        >
          {resolveActionLabel(action, ar, plan)}
        </Button>
      ))}
    </Space>
  );
}

export function ApiPlanWorkspace({ mode }: { mode: PlanMode }) {
  const locale = useLocale();
  const router = useRouter();
  const ar = locale === "ar";
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { cycleId, options: cycleOptions, cycles, setCycleId } = usePerformanceCycle();
  const selectedCycleId = cycleId;
  const [statusFilter, setStatusFilter] = useState<string>();
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [pendingAction, setPendingAction] = useState("");
  const [dialog, setDialog] = useState(false);
  const [managerCycleSelected, setManagerCycleSelected] = useState(false);

  const listParams = useMemo(() => {
    const filter: Record<string, unknown> = {};
    if (selectedCycleId) filter.cycle_id = selectedCycleId;
    if (statusFilter) filter.status = statusFilter;
    return { per_page: 100, ...(Object.keys(filter).length ? { filter } : {}) };
  }, [selectedCycleId, statusFilter]);

  const plans = useQuery({
    queryKey: [...queryKeys.plans, mode, listParams],
    queryFn: () => plansApi.list(listParams),
    enabled: mode === "admin" ? !cycles.isLoading : Boolean(cycleId),
  });
  const status = useQuery({
    queryKey: ["cycles", cycleId, "plan-status"],
    queryFn: () => cyclesApi.planStatus(cycleId!, { per_page: 100 }),
    enabled: mode === "manager" && Boolean(cycleId),
  });
  const adminStatusQueries = useQueries({
    queries: mode === "admin"
      ? (selectedCycleId != null
          ? [selectedCycleId]
          : (cycles.data || []).map((cycle: any) => cycle.id)
        ).map((id: number) => ({
          queryKey: ["cycles", id, "plan-status"],
          queryFn: () => cyclesApi.planStatus(id, { per_page: 200 }),
          select: (response: any) => ({
            ...response,
            data: (response?.data || []).map((member: any) => ({
              ...member,
              cycle_id: member.cycle_id ?? id,
            })),
          }),
          enabled: true,
        }))
      : [],
  });
  const detail = useQuery({
    queryKey: [...queryKeys.plans, "detail", selectedPlan?.id],
    queryFn: () => plansApi.get(selectedPlan.id),
    enabled: Boolean(selectedPlan?.id),
  });


  const invalidatePlanQueries = async (planId?: number) => {
    await qc.invalidateQueries({ queryKey: queryKeys.plans });
    await qc.invalidateQueries({ queryKey: ["cycles"] });
    if (planId) {
      await qc.invalidateQueries({
        queryKey: [...queryKeys.plans, "detail", planId],
      });
      await qc.invalidateQueries({ queryKey: ["plans", planId, "history"] });
    }
  };

  const create = useMutation({
    mutationFn: (id: number) => plansApi.create(id),
    onSuccess: async (plan: any) => {
      message.success(ar ? "تم إنشاء مسودة الخطة" : "Plan draft created");
      setSelectedPlan(plan);
      await invalidatePlanQueries(plan.id);
      router.push(`/${locale}/${mode === "admin" ? "admin/plan-reviews" : mode === "manager" ? "manager/objectives" : "employee/objectives"}/${plan.id}`);
    },
    onError: (error: Error) => {
      const apiError = error as ApiRequestError;
      const existingId = (apiError as any)?.details?.plan_id;
      if (existingId) {
        message.info(ar ? "الخطة موجودة مسبقاً" : "Plan already exists");
        router.push(`/${locale}/${mode === "admin" ? "admin/plan-reviews" : mode === "manager" ? "manager/objectives" : "employee/objectives"}/${existingId}`);
        return;
      }
      message.error(error.message);
    },
  });

  const transition = useMutation({
    mutationFn: ({
      id,
      action,
      body,
    }: {
      id: number;
      action: string;
      body: any;
    }) => plansApi.transition(id, action, body),
    onSuccess: async (plan: any) => {
      message.success(ar ? "تم تنفيذ الإجراء" : "Workflow action completed");
      setDialog(false);
      setPendingAction("");
      if (plan?.id) setSelectedPlan(plan);
      await invalidatePlanQueries(plan?.id || selectedPlan?.id);
    },
    onError: (error: Error) => message.error(error.message),
  });

  const removePlan = useMutation({
    mutationFn: (id: number) => plansApi.remove(id),
    onSuccess: async () => {
      message.success(ar ? "تم حذف المسودة" : "Draft deleted");
      const id = selectedPlan?.id;
      setSelectedPlan(null);
      await invalidatePlanQueries(id);
    },
    onError: (error: Error) => message.error(error.message),
  });



  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const rows = ((plans.data as any)?.data || []) as Plan[];
  const members = mode === "admin"
    ? adminStatusQueries.flatMap((query) => ((query.data as any)?.data || []).map((member: any) => ({ ...member })))
    : (status.data as any)?.data || [];
  const managerCycleList = (cycles.data || []) as any[];
  const showManagerCycleList = mode === "manager" && managerCycleList.length > 1 && !managerCycleSelected;
  const managerEmployeeRows = members.map((member: any) => ({
    ...member,
    employee: member.employee || {},
    hasPlan: member.plan_id != null,
  }));
  const cycleName = (cycle: any) => {
    const name = typeof cycle.name === "object" ? (ar ? cycle.name.ar || cycle.name.en : cycle.name.en || cycle.name.ar) : cycle.name;
    return [name || t("Performance cycle", "دورة الأداء"), cycle.performance_year].filter(Boolean).join(" · ");
  };
  const memberByPlanId = new Map<number, any>(members.filter((member: any) => member.plan_id != null).map((member: any) => [Number(member.plan_id), member]));
  const adminStatusLoading = adminStatusQueries.some((query) => query.isFetching);
  const openAction = (plan: any, action: string) => {
    setSelectedPlan(plan);
    setPendingAction(action);
    // Return needs the objective/KPI tree; wait for detail if the list row is slim.
    if (action === "return" && !plan?.objectives?.length && plan?.id !== detail.data?.id) {
      setDialog(false);
      // detail query will load after selection; open modal once tree is present
      return;
    }
    setDialog(true);
  };

  const dialogOpen = dialog || (pendingAction === "return" && Boolean(selectedPlan?.id) && detail.data?.id === selectedPlan?.id);

  const title =
    mode === "admin"
      ? t("Plan reviews", "مراجعة الخطط")
      : mode === "manager"
        ? t("Team objectives", "أهداف الفريق")
        : t("My plan", "خطتي");
  const subtitle =
    mode === "admin"
      ? t(
          "Review submitted performance plans, approve them, or return them with feedback.",
          "راجع خطط الأداء المقدمة واعتمدها أو أعدها مع الملاحظات.",
        )
      : mode === "manager"
        ? t(
            "Create, review, and manage your team’s performance objectives throughout the active cycle.",
            "أنشئ أهداف فريقك وراجعها وأدرها طوال دورة الأداء الحالية.",
          )
        : t(
            "Review your performance plan, confirm your objectives, or request changes.",
            "راجع خطة أدائك وأكد أهدافك أو اطلب إجراء تعديلات.",
          );

  return (
    <AppShell
      role={
        mode === "admin" ? "admin" : mode === "manager" ? "manager" : "employee"
      }
      title={title}
      subtitle={subtitle}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16, width: "100%" }}>
        <Card>
          {mode === "manager" && showManagerCycleList && (
            <>
              <div style={{ marginBottom: 16 }}>
                <Typography.Title level={5} style={{ marginBottom: 4 }}>{t("Select a performance cycle", "اختر دورة الأداء")}</Typography.Title>
                <Typography.Text type="secondary">{t("Choose a cycle to view its employees and their objective plans.", "اختر دورة لعرض الموظفين وخطط أهدافهم.")}</Typography.Text>
              </div>
              <DataTable
                rowKey="id"
                dataSource={managerCycleList}
                loading={cycles.isFetching}
                pagination={false}
                locale={{ emptyText: t("No performance cycles available.", "لا توجد دورات أداء متاحة.") }}
                rowClassName={() => "plan-row manager-cycle-row"}
                onRow={(cycle: any) => ({ onClick: () => { setCycleId(Number(cycle.id)); setManagerCycleSelected(true); } })}
                columns={[
                  { title: t("Performance cycle", "دورة الأداء"), render: (_: unknown, cycle: any) => <Typography.Text strong>{cycleName(cycle)}</Typography.Text> },
                  { title: t("Period", "الفترة"), width: 230, render: (_: unknown, cycle: any) => {
                    const start = cycle.start_date || cycle.starts_at;
                    const end = cycle.end_date || cycle.ends_at;
                    return start || end ? `${start ? new Date(start).toLocaleDateString(locale) : "—"} – ${end ? new Date(end).toLocaleDateString(locale) : "—"}` : "—";
                  } },
                  { title: t("Status", "الحالة"), width: 140, render: (_: unknown, cycle: any) => {
                    const statusKey = String(typeof cycle.status === "object" ? cycle.status?.key || "" : cycle.status || "").toLowerCase();
                    const statusLabel = typeof cycle.status === "object" ? cycle.status?.label : cycle.status;
                    const isActive = cycle.is_active || cycle.is_current || cycle.active || ["active", "current", "ongoing"].includes(statusKey) || ["active", "current", "ongoing"].includes(String(statusLabel || "").toLowerCase());
                    return (
                      <Tag color={isActive ? "green" : "default"} style={{ borderRadius: 12, paddingInline: 10, fontWeight: 600 }}>
                        {isActive ? t("Active", "نشطة") : statusLabel || t("Available", "متاحة")}
                      </Tag>
                    );
                  } },
                  { title: t("Action", "الإجراء"), width: 170, render: (_: unknown, cycle: any) => (
                    <Button
                      type="primary"
                      size="middle"
                      icon={<TeamOutlined />}
                      onClick={(event) => {
                        event.stopPropagation();
                        setCycleId(Number(cycle.id));
                        setManagerCycleSelected(true);
                      }}
                      style={{ fontWeight: 500 }}
                    >
                      {t("View employees", "عرض الموظفين")}
                    </Button>
                  ) },
                ]}
              />
            </>
          )}
          {mode === "manager" && !showManagerCycleList && (
            <>
              {managerCycleList.length > 1 && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
                  <div>
                    <Typography.Title level={5} style={{ marginBottom: 2 }}>{cycleName(managerCycleList.find((cycle: any) => Number(cycle.id) === Number(cycleId)) || {})}</Typography.Title>
                    <Typography.Text type="secondary">{t("Employees included in this performance cycle", "الموظفون المدرجون في دورة الأداء")}</Typography.Text>
                  </div>
                  <Button onClick={() => setManagerCycleSelected(false)}>{t("Back to cycles", "العودة إلى الدورات")}</Button>
                </div>
              )}
              <DataTable
                rowKey={(record: any) => record.cycle_member_id ?? record.employee?.id}
                dataSource={managerEmployeeRows}
                loading={status.isFetching || create.isPending}
                pagination={{ pageSize: 10, showTotal: (total) => ar ? `${total} موظف` : `${total} employees`, hideOnSinglePage: true }}
                scroll={{ x: 850 }}
                locale={{ emptyText: <Empty description={t("No employees are assigned to this cycle.", "لا يوجد موظفون ضمن هذه الدورة.")} /> }}
                rowClassName={() => "plan-row manager-employee-row"}
                onRow={(record: any) => ({ onClick: () => {
                  if (record.plan_id != null) router.push(`/${locale}/manager/objectives/${record.plan_id}`);
                  else if (record.cycle_member_id != null) create.mutate(Number(record.cycle_member_id));
                } })}
                columns={[
                  {
                    title: t("Employee", "الموظف"),
                    width: 260,
                    render: (_: unknown, record: any) => {
                      const employeeName = record.employee?.name || record.employee?.full_name || "—";
                      const initials = employeeName === "—"
                        ? "—"
                        : employeeName.trim().split(/\\s+/).slice(0, 2).map((part: string) => part[0]).join("").toLocaleUpperCase();
                      return (
                        <Space size={10} align="center">
                          <Avatar
                            size={38}
                            style={{
                              flexShrink: 0,
                              backgroundColor: "#e8eef8",
                              color: "#163366",
                              fontWeight: 600,
                            }}
                          >
                            {initials}
                          </Avatar>
                          <Typography.Text
                            strong
                            ellipsis={{ tooltip: employeeName }}
                            style={{ maxWidth: 190, color: "var(--ant-color-text)" }}
                          >
                            {employeeName}
                          </Typography.Text>
                        </Space>
                      );
                    },
                  },
                  { title: t("Employee code", "الرقم الوظيفي"), width: 150, render: (_: unknown, record: any) => record.employee?.code || "—" },
                  { title: t("Job title", "المسمى الوظيفي"), width: 190, render: (_: unknown, record: any) => record.employee?.job_title?.name || "—" },
                  { title: t("Department", "الإدارة"), width: 190, render: (_: unknown, record: any) => record.employee?.department?.name || "—" },
                  { title: t("Plan status", "حالة الخطة"), width: 190, render: (_: unknown, record: any) => record.hasPlan ? planStatusTag(record.status, ar) : <Tag>{t("No plan", "لا توجد خطة")}</Tag> },
                  { title: t("Action", "الإجراء"), width: 150, render: (_: unknown, record: any) => record.hasPlan ? <Button type="link">{t("Open plan", "فتح الخطة")}</Button> : <Button type="primary" size="small" loading={create.isPending}>{t("Create plan", "إنشاء خطة")}</Button> },
                ]}
              />
            </>
          )}
          {mode !== "manager" && <>
          <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>

            {mode === "admin" && (
              <>
                <Col xs={24} md={8}>
                  <Select
                    showSearch
                    optionFilterProp="label"
                    style={{ width: "100%", height: 42 }}
                    placeholder={t("Select performance cycle", "اختر دورة الأداء")}
                    value={cycleId}
                    onChange={setCycleId}
                    options={cycleOptions}
                    loading={cycles.isFetching}
                  />
                </Col>
                <Col xs={24} md={8}>
                  <Select
                    allowClear
                    style={{ width: "100%" }}
                    placeholder={t("Stored status", "الحالة المخزنة")}
                    value={statusFilter}
                    onChange={setStatusFilter}
                    options={[
                      { value: "pending_admin", label: t("Pending admin", "بانتظار الإدارة") },
                      { value: "returned", label: t("Returned", "معادة") },
                      { value: "pending_employee", label: t("Pending employee", "بانتظار الموظف") },
                      { value: "approved", label: t("Approved", "معتمدة") },
                      { value: "draft", label: t("Draft", "مسودة") },
                    ]}
                  />
                </Col>
                <Col xs={24} md={8}>
                  <Select
                    showSearch
                    optionFilterProp="label"
                    style={{ width: "100%" }}
                    placeholder={t("Select a member without a plan", "اختر عضواً بلا خطة")}
                    options={members
                      .filter((member: any) => !member.plan_id)
                      .map((member: any) => {
                        const cycleLabel = cycleOptions.find((option) => option.value === member.cycle_id)?.label;
                        const employeeName = member.employee?.name || member.employee?.full_name || member.cycle_member_id;
                        return {
                          value: member.cycle_member_id,
                          label: selectedCycleId == null && cycleLabel ? `${employeeName} · ${cycleLabel}` : employeeName,
                        };
                      })}
                    onChange={(id) => create.mutate(id)}
                    loading={adminStatusLoading || create.isPending}
                    disabled={!members.some((member: any) => !member.plan_id)}
                  />
                </Col>
              </>
            )}
          </Row>

          {plans.isError && rows.length === 0 ? (
            <Alert type="error" showIcon title={(plans.error as Error).message} />
          ) : (
            <DataTable
              rowKey="id"
              size="middle"
              loading={{ spinning: plans.isFetching, delay: 150 }}
              locale={{ emptyText: <Empty description={t("No plans yet.", "لا توجد خطط بعد.")} /> }}
              dataSource={rows}
              pagination={{
                pageSize: 8,
                showTotal: (n) =>
                  ar ? `${n} خطة` : `${n} plan${n === 1 ? "" : "s"}`,
              }}
              scroll={{ x: "max-content" }}
              rowClassName={() => "plan-row"}
              onRow={(record) => ({
                onClick: () => router.push(`/${locale}/${mode === "admin" ? "admin/plan-reviews" : mode === "manager" ? "manager/objectives" : "employee/objectives"}/${record.id}`),
                onKeyDown: (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    router.push(`/${locale}/${mode === "admin" ? "admin/plan-reviews" : mode === "manager" ? "manager/objectives" : "employee/objectives"}/${record.id}`);
                  }
                },
                tabIndex: 0,
                role: "button",
                "aria-label": t("Open plan details", "فتح تفاصيل الخطة"),
              })}
              columns={[
                ...(mode !== "employee" ? [
                  {
                    title: t("Code", "الرقم"),
                    width: 100,
                    render: (_: unknown, row: Plan) =>
                      row.employee?.code ? `#${row.employee.code}` : "—",
                  },
                  {
                    title: t("Employee", "الموظف"),
                    width: 180,
                    ellipsis: true,
                    render: (_: unknown, r: Plan) => (
                      <Typography.Text style={{ color: "#000", fontWeight: 500 }}>
                        {r.employee?.name || (r.employee as any)?.full_name || "—"}
                      </Typography.Text>
                    ),
                  },
                ] : []),
                ...(mode !== "manager" && mode !== "employee" ? [
                  {
                    title: t("Current manager", "المدير الحالي"),
                    width: 240,
                    render: (_: unknown, row: Plan) => {
                      const member = memberByPlanId.get(Number(row.id));
                      const manager = (row as any).current_manager || member?.current_manager;
                      return manager ? (
                        <Typography.Text strong>
                          {manager.name || manager.full_name || "—"}
                        </Typography.Text>
                      ) : "—";
                    },
                  },
                ] : []),
                ...(mode === "manager" || mode === "employee" ? [
                  {
                    title: t("Performance cycle", "دورة الأداء"),
                    width: 220,
                    render: (_: unknown, row: Plan) => {
                      const cycle = (row as any).cycle;
                      const cycleName = typeof cycle?.name === "object"
                        ? (ar ? cycle.name.ar || cycle.name.en : cycle.name.en || cycle.name.ar)
                        : cycle?.name;
                      const cycleOption = cycleOptions.find((option) => option.value === Number((row as any).cycle_id));
                      return <Typography.Text strong>{cycleName || cycleOption?.label || "—"}</Typography.Text>;
                    },
                  },
                ] : []),
                {
                  title: t("Status", "الحالة"),
                  dataIndex: "status",
                  width: 210,
                  render: (v: Plan["status"]) => planStatusTag(v, ar),
                },
                {
                  title: t("Attention", "متابعة"),
                  width: 120,
                  render: (_: unknown, r: Plan) =>
                    r.requires_admin_attention ? (
                      <Tag color="orange">{t("Required", "مطلوب")}</Tag>
                    ) : (
                      "—"
                    ),
                },
                {
                  title: t("Actions", "الإجراءات"),
                  width: 76,
                  align: "center" as const,
                  render: (_: unknown, r: Plan) => {
                    if (mode !== "admin") {
                      return (
                        <ActionButtons
                          actions={r.allowed_actions || []}
                          ar={ar}
                          plan={r}
                          onAction={(action) => openAction(r, action)}
                        />
                      );
                    }

                    // Prefer backend permissions. The current list response exposes
                    // status but not allowed_actions; pending_admin is reviewable by Admin.
                    const actions = Array.isArray(r.allowed_actions)
                      ? workflowActions(r.allowed_actions)
                      : r.status?.key === "pending_admin"
                        ? ["approve", "return"]
                        : [];
                    const menuItems = actions.map((action) => ({
                      key: action,
                      label: resolveActionLabel(action, ar, r),
                      danger: action === "return" || action === "delete",
                    }));

                    return (
                      <div onClick={(event) => event.stopPropagation()}>
                        <Dropdown
                          trigger={["click"]}
                          placement={ar ? "bottomLeft" : "bottomRight"}
                          menu={{
                            items: menuItems,
                            onClick: ({ key }) => openAction(r, String(key)),
                          }}
                        >
                          <Button
                            type="text"
                            size="small"
                            aria-label={t("Plan actions", "إجراءات الخطة")}
                            icon={<MoreOutlined />}
                            disabled={!menuItems.length}
                            onClick={(event) => event.stopPropagation()}
                          />
                        </Dropdown>
                      </div>
                    );
                  },
                },
              ]}
            />
          )}
          </>}
        </Card>

        <PlanActionModal
          open={dialogOpen}
          action={pendingAction}
          ar={ar}
          plan={detail.data || selectedPlan}
          loading={transition.isPending || removePlan.isPending}
          onCancel={() => {
            setDialog(false);
            setPendingAction("");
          }}
          onConfirm={(payload) => {
            if (!selectedPlan) return;
            if (pendingAction === "delete") {
              removePlan.mutate(selectedPlan.id);
              setDialog(false);
              setPendingAction("");
              return;
            }
            transition.mutate({
              id: selectedPlan.id,
              action: pendingAction,
              body: {
                version: (detail.data || selectedPlan).version,
                ...payload,
              },
            });
          }}
        />
      </div>

      <style>{`
        .plan-row { cursor: pointer; transition: background-color 0.15s ease; }
        .plan-row:hover > td { background: rgba(22, 119, 255, 0.06) !important; }
        .plan-row:focus-visible { outline: 2px solid #163366; outline-offset: -2px; }
        .manager-cycle-row, .manager-employee-row { cursor: pointer; }
        .manager-cycle-row:hover > td, .manager-employee-row:hover > td { background: rgba(22, 51, 102, 0.06) !important; }
      `}</style>
    </AppShell>
  );
}
