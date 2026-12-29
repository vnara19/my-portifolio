"use client";
import { useT } from "@/lib/i18n/provider";

import { usePositionMoney } from "./position-money-context";

import { englishLabel } from "@/lib/english-labels";

import NumberFlow from "@number-flow/react";
import { ArrowDownRightIcon, ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";

import { KpiCard } from "@/components/product/kpi-card";



const percentFormat = new Intl.NumberFormat("en-GB", {
  style: "percent",
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

export function ChangeKpiCard({
  label,
  changeBrl,
  changePercent,
  emptyDetail,
  detailSuffix,
  testId,
  footer,
  inlineDetail=false,
}: {
  label: string;
  changeBrl: number | null;
  changePercent: number | null;
  emptyDetail: string;
  detailSuffix?: string;
  testId?: string;
  footer?: ReactNode;
  inlineDetail?:boolean;
}) {
 const tr = useT();

 const { formatBrl } = usePositionMoney();

  return (
    <KpiCard
      label={tr(englishLabel(label))}
      testId={testId}
      footer={footer}
      icon={
        (changeBrl ?? 0) >= 0 ? (
          <ArrowUpRightIcon aria-hidden="true" size={18} weight="bold" />
        ) : (
          <ArrowDownRightIcon aria-hidden="true" size={18} weight="bold" />
        )
      }
      tone={changeBrl === null ? "neutral" : changeBrl >= 0 ? "up" : "down"}
      valueText={changePercent === null ? "—" : percentFormat.format(changePercent / 100)}
      value={
        changePercent === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-1"><NumberFlow
            value={changePercent / 100}
            format={{ style: "percent", maximumFractionDigits: 2, signDisplay: "exceptZero" }}
            locales="en-GB"
          />{inlineDetail&&changeBrl!==null?<span className="text-[11px] font-normal text-muted-foreground">{formatBrl(changeBrl)}</span>:null}</span>
        )
      }
      detail={inlineDetail&&changeBrl!==null?null:
        changeBrl === null
          ? emptyDetail
          : detailSuffix
            ? `${formatBrl(changeBrl)} ${detailSuffix}`
            : formatBrl(changeBrl)
      }
    />
  );
}
