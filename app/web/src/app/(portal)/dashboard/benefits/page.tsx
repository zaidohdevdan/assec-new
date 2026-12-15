"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { BenefitImage } from "@/components/ui/BenefitImage";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { sanitizeHtml } from "@/lib/sanitize";
import {
  Trash2,
  Plus,
  X,
  MapPin,
  Edit3,
  Heart,
  Shield,
  Key,
  ShieldCheck,
  Landmark,
  Info,
  Search,
  Loader2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { compressImage, uploadImageDataUrl } from "@/lib/image";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_SELECT_CLS,
  PORTAL_LABEL_CLS,
} from "@/components/portal/ui";

interface BenefitItem {
  id: string;
  title: string;
  tag: string;
  description: string;
  details?: string | null;
  image?: string | null;
  icon?: string;
  location?: string | null;
  amenities: string[];
  active: boolean;
}

const benefitSchema = z.object({
  title: z.string().min(3, "O título deve conter pelo menos 3 caracteres"),
  tag: z.string().min(2, "Selecione uma categoria"),
  description: z.string().min(5, "A descrição deve conter pelo menos 5 caracteres"),
  details: z.string().optional(),
  icon: z.string().min(2, "Selecione um ícone para o benefício"),
  image: z.string().optional(),
  location: z.string().optional(),
  amenitiesString: z.string().optional(),
  active: z.boolean().optional(),
});

type BenefitFormData = z.infer<typeof benefitSchema>;

const iconOptions = [
  { value: "Shield", label: "Escudo (Jurídico)", icon: Shield },
  { value: "Heart", label: "Coração (Saúde)", icon: Heart },
  { value: "Key", label: "Chave (Educação)", icon: Key },
  { value: "ShieldCheck", label: "Escudo com Check (Assistência)", icon: ShieldCheck },
  { value: "Landmark", label: "Pousada/Monumento (Lazer)", icon: Landmark },
];

const categoryOptions = ["Jurídico", "Saúde", "Educação", "Lazer", "Assistência"];

const tagColors: Record<string, string> = {
  "jurídico": "bg-blue-50 text-blue-700 border-blue-200",
  "saúde": "bg-green-50 text-green-700 border-green-200",
  "educação": "bg-purple-50 text-purple-700 border-purple-200",
  "lazer": "bg-amber-50 text-amber-700 border-amber-200",
  "assistência": "bg-slate-50 text-slate-700 border-slate-200",
};

export default function BenefitsManagementPage() {
  const { confirm, ConfirmDialogModal } = useConfirmDialog();
  const [benefits, setBenefits] = React.useState<BenefitItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [base64Image, setBase64Image] = React.useState<string>("");
  const [editingBenefit, setEditingBenefit] = React.useState<BenefitItem | null>(null);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterActive, setFilterActive] = React.useState("all");
  const [filterCategory, setFilterCategory] = React.useState("all");

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<BenefitFormData>({
    resolver: zodResolver(benefitSchema),
    defaultValues: {
      image: "",
      active: true,
      tag: "Saúde",
      icon: "Heart",
    },
  });

  const selectedTag = watch("tag");
  const detailsValue = watch("details") || "";

  const normalizeDetailsPayload = (raw?: string): string | null => {
    const trimmed = raw?.trim() || "";
    if (!trimmed || trimmed === "<p></p>") return null;
    return sanitizeHtml(trimmed);
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      try {
        const base64 = await compressImage(file, {
          maxWidth: 1280,
          maxHeight: 720,
          quality: 0.82,
          format: "image/webp",
        });
        const uploadedUrl = await uploadImageDataUrl(base64, "benefits");
        setBase64Image(uploadedUrl);
        setValue("image", uploadedUrl, { shouldValidate: true });
      } catch (err) {
        console.error("Erro ao enviar imagem do benefício:", err);
        setSubmitError(
          (err as Error).message || "Erro ao enviar a imagem do benefício."
        );
      }
    }
  };

  const handleRemoveImage = () => {
    setBase64Image("");
    setValue("image", "", { shouldValidate: true });
  };

  const fetchBenefits = async () => {
    try {
      const res = await apiFetch("/benefits?all=true");
      if (res.ok) {
        const data = await res.json();
        setBenefits(data);
      }
    } catch (err) {
      console.error("Failed to load benefits:", err);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchBenefits();
  }, []);

  const onCreateBenefit = async (data: BenefitFormData) => {
    setLoading(true);
    setSubmitError(null);
    try {
      // Parse amenities
      const amenities = data.amenitiesString
        ? data.amenitiesString.split(",").map(s => s.trim()).filter(Boolean)
        : [];

      const sanitizedDetails = normalizeDetailsPayload(data.details);

      const payload: Partial<BenefitItem> = {
        title: data.title,
        tag: data.tag,
        description: data.description,
        details: sanitizedDetails ?? undefined,
        icon: data.icon,
        image: data.image || undefined,
        active: data.active ?? true,
      };

      if (data.tag === "Lazer") {
        payload.location = data.location || undefined;
        payload.amenities = amenities;
      }

      const res = await apiFetch("/benefits", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        reset();
        setBase64Image("");
        setFormOpen(false);
        await fetchBenefits();
      } else {
        const err = await res.json();
        setSubmitError(err?.message ?? "Erro ao salvar benefício.");
      }
    } catch (err) {
      console.error("Save benefit failed:", err);
      setSubmitError("Erro de conexão. Verifique se o servidor do backend está ativo.");
    } finally {
      setLoading(false);
    }
  };

  const onUpdateBenefit = async (data: BenefitFormData) => {
    if (!editingBenefit) return;
    setLoading(true);
    setSubmitError(null);
    try {
      const amenities = data.amenitiesString
        ? data.amenitiesString.split(",").map(s => s.trim()).filter(Boolean)
        : [];

      const sanitizedDetails = normalizeDetailsPayload(data.details);

      const payload: Partial<BenefitItem> = {
        title: data.title,
        tag: data.tag,
        description: data.description,
        details: sanitizedDetails,
        icon: data.icon,
        image: data.image ? data.image : null,
        active: data.active ?? true,
        location: data.tag === "Lazer" ? data.location || null : null,
        amenities: data.tag === "Lazer" ? amenities : [],
      };

      const res = await apiFetch(`/benefits/${editingBenefit.id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        reset();
        setBase64Image("");
        setEditingBenefit(null);
        setFormOpen(false);
        await fetchBenefits();
      } else {
        const err = await res.json();
        setSubmitError(err?.message ?? "Erro ao atualizar benefício.");
      }
    } catch (err) {
      console.error("Update benefit failed:", err);
      setSubmitError("Erro de conexão. Verifique se o servidor do backend está ativo.");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (data: BenefitFormData) => {
    if (data.tag === "Lazer" && !data.location) {
      setSubmitError("Informe a localização para benefícios da categoria Lazer.");
      return;
    }
    if (editingBenefit) {
      onUpdateBenefit(data);
    } else {
      onCreateBenefit(data);
    }
  };

  const handleEditClick = (benefit: BenefitItem) => {
    const rawDetails = benefit.details || "";
    const editorDetails =
      rawDetails && !/<[a-z][\s\S]*>/i.test(rawDetails)
        ? rawDetails
            .split(/\n{2,}/)
            .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
            .join("")
        : rawDetails;

    setEditingBenefit(benefit);
    setFormOpen(true);
    setValue("title", benefit.title);
    setValue("tag", benefit.tag);
    setValue("description", benefit.description);
    setValue("details", editorDetails);
    setValue("icon", benefit.icon || "Shield");
    setValue("image", benefit.image || "");
    setValue("location", benefit.location || "");
    setValue("amenitiesString", benefit.amenities?.join(", ") || "");
    setValue("active", benefit.active);
    setBase64Image(benefit.image || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancelEdit = () => {
    setEditingBenefit(null);
    setFormOpen(false);
    reset();
    setBase64Image("");
    setSubmitError(null);
  };

  const onDeleteBenefit = async (id: string) => {
    const ok = await confirm({
      title: "Excluir Benefício?",
      description:
        "Tem certeza que deseja excluir permanentemente este benefício?",
      confirmLabel: "Excluir Benefício",
    });
    if (!ok) return;
    setLoading(true);
    try {
      const res = await apiFetch(`/benefits/${id}`, { method: "DELETE" });
      if (res.ok) {
        await fetchBenefits();
      }
    } catch (err) {
      console.error("Delete benefit failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredBenefits = benefits.filter((b) => {
    const matchesSearch =
      b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.tag.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.location && b.location.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesActive =
      filterActive === "all" ||
      (filterActive === "active" && b.active) ||
      (filterActive === "inactive" && !b.active);

    const matchesCategory =
      filterCategory === "all" ||
      b.tag.toLowerCase() === filterCategory.toLowerCase();

    return matchesSearch && matchesActive && matchesCategory;
  });

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Gerenciar benefícios"
        description="Cadastre e edite os benefícios, convênios e pousadas/unidades de lazer da associação."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Gerenciar benefícios" },
        ]}
        actions={
          <button
            type="button"
            onClick={() => {
              if (editingBenefit) {
                handleCancelEdit();
              } else {
                setFormOpen(!formOpen);
              }
            }}
            className={formOpen ? PORTAL_SECONDARY_BTN : PORTAL_PRIMARY_BTN}
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{formOpen ? "Cancelar / fechar" : "Novo benefício"}</span>
          </button>
        }
      />

      {/* Form Card */}
      {formOpen && (
        <PortalCard
          title={editingBenefit ? `Editando: ${editingBenefit.title}` : "Novo benefício"}
          description="Configure categoria, descrição, mídia e condições de utilização"
        >
          {submitError && (
            <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700 flex items-center gap-2" role="alert">
              <X className="h-4 w-4 shrink-0 text-rose-600 cursor-pointer" onClick={() => setSubmitError(null)} />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <Input
                  label="Título do benefício"
                  placeholder="Ex: Convênio com Plano Odontológico Sorriso +"
                  error={errors.title?.message}
                  {...register("title")}
                />
              </div>
              <div>
                <label className={PORTAL_LABEL_CLS}>Categoria</label>
                <select className={PORTAL_SELECT_CLS} {...register("tag")}>
                  {categoryOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {errors.tag?.message && (
                  <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.tag.message}</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={PORTAL_LABEL_CLS}>Ícone representativo</label>
                <select className={PORTAL_SELECT_CLS} {...register("icon")}>
                  {iconOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {errors.icon?.message && (
                  <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.icon.message}</span>
                )}
              </div>

              <div>
                <label className={PORTAL_LABEL_CLS}>
                  Imagem ilustrativa (opcional — enquadramento adaptativo)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className={`${PORTAL_INPUT_CLS} py-1`}
                />
                <span className="text-[11px] text-[#6B7280] mt-1 block">
                  Otimizada automaticamente até 1280×720 (WebP) sem cortar logotipos ou banners verticais.
                </span>
                {base64Image && (
                  <div className="mt-2 relative max-w-xs rounded-xl overflow-hidden border border-[#E6E8F0]">
                    <BenefitImage
                      src={base64Image}
                      alt="Prévia responsiva do benefício"
                      variant="card"
                    />
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="absolute top-2 right-2 z-20 bg-rose-600 hover:bg-rose-700 text-white rounded-full p-1 shadow-md transition-colors"
                      title="Remover imagem"
                      aria-label="Remover imagem"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Conditional Fields for Pousada / Lazer */}
            {selectedTag === "Lazer" && (
              <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-4">
                <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold">
                  <Landmark className="h-4 w-4" />
                  <span>Informações específicas de pousada / lazer</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Localização / endereço da pousada"
                    placeholder="Ex: Guaramiranga - Serra de Baturité"
                    error={errors.location?.message}
                    {...register("location")}
                  />
                  <Input
                    label="Comodidades (separadas por vírgula)"
                    placeholder="Ex: Piscina, Wi-Fi, Estacionamento, Café da manhã"
                    error={errors.amenitiesString?.message}
                    {...register("amenitiesString")}
                  />
                </div>
              </div>
            )}

            <div>
              <Input
                label="Descrição curta"
                placeholder="Ex: Descontos de até 40% em consultas odontológicas."
                error={errors.description?.message}
                {...register("description")}
              />
            </div>

            <div>
              <label className={PORTAL_LABEL_CLS}>
                Detalhes completos (opcional)
              </label>
              <RichTextEditor
                value={detailsValue}
                onChange={(html) => setValue("details", html, { shouldDirty: true })}
                minHeight={220}
                placeholder="Descreva regras, descontos, como utilizar, endereços, contatos ou tabelas de valores..."
              />
              {errors.details?.message && (
                <span className="text-xs text-rose-600 font-medium mt-1 block">
                  {errors.details.message}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="active"
                className="h-4 w-4 rounded border-[#D8DCE6] text-[#1D4ED8] focus:ring-[#1D4ED8]"
                {...register("active")}
              />
              <label htmlFor="active" className="text-xs sm:text-sm font-medium text-[#111827]">
                Benefício ativo (visível na página pública)
              </label>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#F0F1F6]">
              <button
                type="button"
                onClick={handleCancelEdit}
                className={PORTAL_SECONDARY_BTN}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className={PORTAL_PRIMARY_BTN}
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{editingBenefit ? "Salvar alterações" : "Cadastrar benefício"}</span>
              </button>
            </div>
          </form>
        </PortalCard>
      )}

      {/* Benefits List */}
      <PortalCard
        title="Convênios e benefícios cadastrados"
        description={`${filteredBenefits.length} registro(s) encontrado(s)`}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pb-5 mb-5 border-b border-[#F0F1F6]">
          <div className="relative flex items-center">
            <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por título, categoria, descrição..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${PORTAL_INPUT_CLS} pl-9`}
            />
          </div>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className={PORTAL_SELECT_CLS}
          >
            <option value="all">Todas as categorias</option>
            {categoryOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            value={filterActive}
            onChange={(e) => setFilterActive(e.target.value)}
            className={PORTAL_SELECT_CLS}
          >
            <option value="all">Todos os status</option>
            <option value="active">Ativos</option>
            <option value="inactive">Inativos</option>
          </select>
        </div>

        {loading && benefits.length === 0 ? (
          <PortalTableSkeleton rows={5} cols={4} />
        ) : filteredBenefits.length === 0 ? (
          <div className="text-center py-10 text-sm text-[#6B7280]">
            Nenhum benefício encontrado com os critérios definidos.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                  <th className="pb-3 pr-4">Título</th>
                  <th className="pb-3 px-4">Categoria</th>
                  <th className="pb-3 px-4">Status</th>
                  <th className="pb-3 px-4">Local / detalhes</th>
                  <th className="pb-3 pl-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1F6]">
                {filteredBenefits.map((b) => {
                  const bTagLower = b.tag.toLowerCase();
                  const badgeColor = tagColors[bTagLower] || "bg-slate-100 text-slate-700 border-slate-200";

                  return (
                    <tr key={b.id} className="text-[#111827] hover:bg-[#F8F9FC] transition-colors">
                      <td className="py-3.5 pr-4 font-medium text-sm max-w-xs truncate" title={b.title}>
                        {b.title}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${badgeColor}`}>
                          {b.tag}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge
                          label={b.active ? "Ativo" : "Inativo"}
                          variant={b.active ? "success" : "danger"}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#4B5563]">
                        {b.tag === "Lazer" && b.location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#1D4ED8]" />
                            <span className="truncate max-w-[160px]">{b.location}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#6B7280]">
                            <Info className="h-3.5 w-3.5" />
                            <span className="truncate max-w-[160px]">{b.description}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <div className="inline-flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditClick(b)}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#4B5563] hover:text-[#111827] hover:bg-[#ECEEF4] transition-colors"
                            title="Editar benefício"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBenefit(b.id)}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                            title="Excluir benefício"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </PortalCard>
      {ConfirmDialogModal}
    </div>
  );
}
