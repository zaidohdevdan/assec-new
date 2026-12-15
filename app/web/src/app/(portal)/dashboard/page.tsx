"use client";

import * as React from "react";
import Link from "next/link";
import { FileText, Mail, Heart, ArrowRight } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { AdminAnalyticsSection } from "@/components/analytics/AdminAnalyticsSection";
import { PortalPageHeader, MetricSparkCard } from "@/components/portal/ui";

interface MessageItem {
  id: string;
  read: boolean;
}

export default function DashboardPage() {
  const [stats, setStats] = React.useState({
    notices: 0,
    benefits: 0,
    messages: 0,
    unreadMessages: 0,
  });
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const fetchData = async () => {
      try {
        const [resNotices, resBenefits, resContact] = await Promise.all([
          apiFetch("/notices"),
          apiFetch("/benefits?all=true"),
          apiFetch("/contact"),
        ]);

        let noticesCount = 0;
        let benefitsCount = 0;
        let contactMessages: MessageItem[] = [];

        if (resNotices.ok) {
          const notices = await resNotices.json();
          noticesCount = notices.length;
        }

        if (resBenefits.ok) {
          const benefits = await resBenefits.json();
          benefitsCount = benefits.length;
        }

        if (resContact.ok) {
          contactMessages = await resContact.json();
        }

        setStats({
          notices: noticesCount,
          benefits: benefitsCount,
          messages: contactMessages.length,
          unreadMessages: contactMessages.filter((m) => !m.read).length,
        });
      } catch (err) {
        console.error("Dashboard fetch error:", err);
      } finally {
        setLoading(false);
      }
    };

    void fetchData();
  }, []);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Métricas de visitas"
        description="Acompanhe o tráfego do portal (visitantes logados e públicos), funil de conversão e acervo institucional."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Métricas de visitas" },
        ]}
        actions={
          <Link
            href="/portal/propostas"
            className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg bg-white hover:bg-[#F5F6FA] text-[#111827] border border-[#D8DCE6] text-xs font-medium transition-colors"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Ver propostas & contatos</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#6B7280]" />
          </Link>
        }
      />

      {/* Inventory & Contact Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricSparkCard
          label="Avisos e notícias"
          value={loading ? "..." : stats.notices}
          subtitle="Publicações no acervo oficial"
          icon={<FileText className="h-4 w-4 text-[#1D4ED8]" />}
          sparkline={[
            Math.max(0, stats.notices - 2),
            Math.max(0, stats.notices - 1),
            stats.notices,
          ]}
          sparkColor="#1D4ED8"
          loading={loading}
        />

        <MetricSparkCard
          label="Benefícios cadastrados"
          value={loading ? "..." : stats.benefits}
          subtitle="Convênios e parcerias registradas"
          icon={<Heart className="h-4 w-4 text-rose-500" />}
          sparkline={[
            Math.max(0, stats.benefits - 1),
            stats.benefits,
            stats.benefits,
          ]}
          sparkColor="#F43F5E"
          loading={loading}
        />

        <MetricSparkCard
          label="Propostas & contatos"
          value={loading ? "..." : stats.messages}
          subtitle={
            !loading && stats.unreadMessages > 0
              ? `${stats.unreadMessages} mensagem(ns) aguardando leitura`
              : "Mensagens recebidas pelo site"
          }
          badge={
            !loading && stats.unreadMessages > 0
              ? `${stats.unreadMessages} pendente(s)`
              : undefined
          }
          badgeVariant="warning"
          icon={<Mail className="h-4 w-4 text-amber-600" />}
          href="/portal/propostas"
          loading={loading}
        />
      </div>

      {/* Analytics Section */}
      <AdminAnalyticsSection />
    </div>
  );
}
