'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApi } from '@/hooks/use-api';
import { useAuth } from '@/contexts/auth-context';
import { usePermissions } from '@/hooks/use-permissions';
import { api, ApiError } from '@/lib/api-client';
import type {
  Asset,
  AssetCategory,
  AssetCondition,
  AssetTrackingType,
  Branch,
  CustomFieldDefinition,
  DepreciationMethod,
  DisplaySettingsRecord,
  LocationNode,
  Paginated,
  Supplier,
} from '@/lib/types';
import { CustomFieldInputs } from '@/components/custom-field-inputs';
import { Card, CardBody } from '@/components/ui/card';
import { Field, Input, Label, Select, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui/alert';
import { PageLoading } from '@/components/ui/spinner';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { QuickCreateCategoryModal } from '@/components/quick-create-category-modal';
import { QuickCreateLocationModal } from '@/components/quick-create-location-modal';
import { QuickCreateSupplierModal } from '@/components/quick-create-supplier-modal';
import { FormPageHeader, IconInput, Required, SectionHeader } from '@/components/ui/form-section';
import {
  BanknoteIcon,
  BarcodeIcon,
  BoxIcon,
  BuildingIcon,
  CalendarIcon,
  ClockIcon,
  FileTextIcon,
  HeartIcon,
  LayersIcon,
  ListIcon,
  MapPinIcon,
  MonitorIcon,
  SaveIcon,
  ShieldIcon,
  SmartphoneIcon,
  TagIcon,
  TypeIcon,
  UserIcon,
  XIcon,
} from '@/components/icons/form-icons';

const TRACKING_TYPES: AssetTrackingType[] = ['FIXED_ASSET', 'CONTROLLED_EQUIPMENT'];
const CONDITIONS: AssetCondition[] = ['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED'];

/** Prisma returns full ISO timestamps (e.g. 2026-01-15T00:00:00.000Z); <input type="date"> needs
 *  just the date portion or it won't show the existing value. */
function toDateInput(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : '';
}

export default function NewAssetPage() {
  return (
    <Suspense>
      <NewAssetPageContent />
    </Suspense>
  );
}

function NewAssetPageContent() {
  const searchParams = useSearchParams();
  const duplicateFromId = searchParams.get('duplicateFrom');
  // Gate on the source asset loading (rather than defaulting state to '' and patching it in via
  // an effect once data arrives) so the form only ever mounts once, with the right initial
  // values already in hand — same reasoning as EditAssetForm: a useState initializer only runs
  // on first mount, it won't pick up data that arrives after the fact.
  const { data: duplicateSource, loading: duplicateLoading } = useApi<Asset>(
    duplicateFromId ? `/assets/${duplicateFromId}` : null,
  );

  if (duplicateFromId && duplicateLoading) return <PageLoading />;

  return <NewAssetForm duplicateSource={duplicateFromId ? (duplicateSource ?? null) : null} />;
}

function NewAssetForm({ duplicateSource }: { duplicateSource: Asset | null }) {
  const router = useRouter();
  const { user } = useAuth();
  const { can } = usePermissions();
  const { data: categoriesPage, refetch: refetchCategories } = useApi<Paginated<AssetCategory>>('/asset-categories', {
    pageSize: 1000,
  });
  const categories = categoriesPage?.items;
  const { data: branchesPage } = useApi<Paginated<Branch>>('/branches', { pageSize: 1000 });
  const branches = branchesPage?.items;
  const { data: locationsPage, refetch: refetchLocations } = useApi<Paginated<LocationNode>>('/locations', { pageSize: 1000 });
  const locations = locationsPage?.items;
  const { data: suppliersPage, refetch: refetchSuppliers } = useApi<Paginated<Supplier>>('/suppliers', { pageSize: 1000 });
  const suppliers = suppliersPage?.items;
  const { data: displaySettings } = useApi<DisplaySettingsRecord>('/settings/display');
  const canSeeCost = Boolean(user && displaySettings?.purchaseCostVisibleRoles.includes(user.role));
  const requiredFields = displaySettings?.assetRequiredFields ?? [];
  const inlineCreateEnabled = displaySettings?.inlineCreateEnabled ?? true;
  const canQuickCreateCategory = inlineCreateEnabled && can('assetCategories.manage');
  const canQuickCreateLocation = inlineCreateEnabled && can('locations.manage');
  const canQuickCreateSupplier = inlineCreateEnabled && can('suppliers.manage');
  const [quickCreateOpen, setQuickCreateOpen] = useState<'category' | 'location' | 'supplier' | null>(null);

  // Serial number, notes and condition note are never copied — they tend to hold unit-specific
  // history that wouldn't apply to a new unit, and a serial must be unique per physical unit.
  // Asset tag is never copied either, since it's always auto-generated server-side (see
  // autoTagCode below).
  const [trackingType, setTrackingType] = useState<AssetTrackingType>(duplicateSource?.trackingType ?? 'FIXED_ASSET');
  const [categoryId, setCategoryId] = useState(duplicateSource?.categoryId ?? '');
  const { data: customFieldDefs } = useApi<CustomFieldDefinition[]>(
    categoryId ? `/asset-categories/${categoryId}/custom-fields` : null,
  );
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>({});
  const [name, setName] = useState(duplicateSource?.name ?? '');
  const [brand, setBrand] = useState(duplicateSource?.brand ?? '');
  const [model, setModel] = useState(duplicateSource?.model ?? '');
  const [description, setDescription] = useState(duplicateSource?.description ?? '');
  const [serialNumber, setSerialNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(toDateInput(duplicateSource?.purchaseDate));
  const [purchaseCost, setPurchaseCost] = useState(duplicateSource?.purchaseCost ?? '');
  const [supplier, setSupplier] = useState(duplicateSource?.supplier ?? '');
  const [warrantyStartDate, setWarrantyStartDate] = useState(toDateInput(duplicateSource?.warrantyStartDate));
  const [warrantyEndDate, setWarrantyEndDate] = useState(toDateInput(duplicateSource?.warrantyEndDate));
  const [warrantyProvider, setWarrantyProvider] = useState(duplicateSource?.warrantyProvider ?? '');
  const [condition, setCondition] = useState<AssetCondition>(duplicateSource?.condition ?? 'NEW');
  const [conditionNote, setConditionNote] = useState('');
  const [branchId, setBranchId] = useState(duplicateSource?.branchId ?? '');
  const [currentLocationId, setCurrentLocationId] = useState(duplicateSource?.currentLocationId ?? '');
  // The asset's branch is derived server-side from its location (there's no separate branchId
  // field to submit) — this just narrows the location list to the chosen branch, since the
  // asset's branch is what the "assign to staff" picker later filters staff by, and picking a
  // location in the wrong branch silently misaligned the two.
  const locationsInBranch = (locations ?? []).filter((l) => !branchId || l.branchId === branchId);
  const [usefulLifeMonths, setUsefulLifeMonths] = useState(duplicateSource?.usefulLifeMonths?.toString() ?? '');
  const [salvageValue, setSalvageValue] = useState(duplicateSource?.salvageValue ?? '');
  const [depreciationMethod, setDepreciationMethod] = useState<'' | DepreciationMethod>(duplicateSource?.depreciationMethod ?? '');
  const [depreciationRate, setDepreciationRate] = useState(duplicateSource?.depreciationRate ?? '');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const confirm = useConfirm();

  // Every category auto-generates its asset tag server-side from its own Code (RBSN-LAP-0001,
  // etc.) — there's no manual-entry path, so the field below is always read-only.
  const selectedCategory = (categories ?? []).find((c) => c.id === categoryId);
  const autoTagCode = selectedCategory?.code ?? null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await confirm({ title: 'Create this asset?' });
    if (!ok) return;
    setSubmitting(true);
    setError(null);
    try {
      const asset = await api.post<Asset>('/assets', {
        trackingType,
        categoryId,
        name,
        brand: brand || undefined,
        model: model || undefined,
        description: description || undefined,
        serialNumber: serialNumber || undefined,
        purchaseDate: purchaseDate || undefined,
        purchaseCost: purchaseCost ? Number(purchaseCost) : undefined,
        supplier: supplier || undefined,
        warrantyStartDate: warrantyStartDate || undefined,
        warrantyEndDate: warrantyEndDate || undefined,
        warrantyProvider: warrantyProvider || undefined,
        condition,
        conditionNote: conditionNote || undefined,
        currentLocationId,
        usefulLifeMonths: usefulLifeMonths ? Number(usefulLifeMonths) : undefined,
        salvageValue: salvageValue ? Number(salvageValue) : undefined,
        depreciationMethod: depreciationMethod || undefined,
        depreciationRate: depreciationMethod === 'REDUCING_BALANCE' && depreciationRate ? Number(depreciationRate) : undefined,
        notes: notes || undefined,
        customFieldValues: (customFieldDefs ?? []).map((def) => ({ fieldId: def.id, value: customFieldValues[def.id] || undefined })),
      });
      router.push(`/assets/${asset.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create asset');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl">
      <FormPageHeader
        icon={<MonitorIcon className="h-7 w-7" />}
        title={duplicateSource ? 'Duplicate Asset' : 'Register New Asset'}
        description={
          duplicateSource
            ? `Copied from ${duplicateSource.assetTag}. A new tag is generated automatically; set a serial number, adjust anything else, then save.`
            : 'Register a fixed asset or controlled equipment item.'
        }
        breadcrumb={[{ label: 'Assets', href: '/assets' }, { label: duplicateSource ? 'Duplicate Asset' : 'New Asset' }]}
      />

      {error && <ErrorAlert message={error} />}

      <form onSubmit={onSubmit}>
        <Card className="mb-4">
          <CardBody>
            <SectionHeader number={1} title="Asset Details" />

            <Field>
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="category">
                  Category <Required />
                </Label>
                {canQuickCreateCategory && (
                  <button
                    type="button"
                    onClick={() => setQuickCreateOpen('category')}
                    className="text-xs font-medium text-gold-dark hover:underline"
                  >
                    + New category
                  </button>
                )}
              </div>
              <IconInput icon={<ListIcon className="h-4 w-4" />}>
                <Select
                  id="category"
                  required
                  className="pl-9"
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setCustomFieldValues({});
                  }}
                >
                  <option value="">Select category</option>
                  {(categories ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </IconInput>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="assetTag">Asset tag</Label>
                <IconInput icon={<TagIcon className="h-4 w-4" />}>
                  {!categoryId ? (
                    <Input id="assetTag" disabled className="pl-9" value="" placeholder="Select a category first" />
                  ) : (
                    <Input id="assetTag" disabled className="pl-9" value="Auto-generated on save" />
                  )}
                </IconInput>
                {autoTagCode && (
                  <p className="mt-1 text-xs text-slate-400">
                    This category auto-generates tags (e.g. {displaySettings?.assetTagPrefix ?? 'RBSN'}-{autoTagCode}-0001).
                  </p>
                )}
              </Field>
              <Field>
                <Label htmlFor="trackingType">
                  Tracking type <Required />
                </Label>
                <IconInput icon={<BoxIcon className="h-4 w-4" />}>
                  <Select
                    id="trackingType"
                    className="pl-9"
                    value={trackingType}
                    onChange={(e) => setTrackingType(e.target.value as AssetTrackingType)}
                  >
                    {TRACKING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.replace('_', ' ')}
                      </option>
                    ))}
                  </Select>
                </IconInput>
              </Field>
            </div>

            <Field>
              <Label htmlFor="name">
                Name <Required />
              </Label>
              <IconInput icon={<TypeIcon className="h-4 w-4" />}>
                <Input
                  id="name"
                  required
                  placeholder="Enter asset name"
                  className="pl-9"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </IconInput>
            </Field>

            <Field>
              <Label htmlFor="description">Description</Label>
              <IconInput icon={<FileTextIcon className="h-4 w-4" />} align="top">
                <Textarea
                  id="description"
                  rows={2}
                  placeholder="Enter a description of this asset…"
                  className="pl-9"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </IconInput>
            </Field>

            <Field>
              <Label htmlFor="branch">
                Branch <Required />
              </Label>
              <IconInput icon={<BuildingIcon className="h-4 w-4" />}>
                <Select
                  id="branch"
                  required
                  className="pl-9"
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setCurrentLocationId('');
                  }}
                >
                  <option value="">Select branch</option>
                  {(branches ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </IconInput>
            </Field>

            <Field>
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="location">
                  Current location <Required />
                </Label>
                {canQuickCreateLocation && (
                  <button
                    type="button"
                    onClick={() => setQuickCreateOpen('location')}
                    className="text-xs font-medium text-gold-dark hover:underline"
                  >
                    + New location
                  </button>
                )}
              </div>
              <IconInput icon={<MapPinIcon className="h-4 w-4" />}>
                <Select
                  id="location"
                  required
                  disabled={!branchId}
                  className="pl-9"
                  value={currentLocationId}
                  onChange={(e) => setCurrentLocationId(e.target.value)}
                >
                  <option value="">{branchId ? 'Select location' : 'Select a branch first'}</option>
                  {locationsInBranch.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.type})
                    </option>
                  ))}
                </Select>
              </IconInput>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="brand">Brand</Label>
                <IconInput icon={<BuildingIcon className="h-4 w-4" />}>
                  <Input
                    id="brand"
                    placeholder="Enter brand"
                    className="pl-9"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                  />
                </IconInput>
              </Field>
              <Field>
                <Label htmlFor="model">Model</Label>
                <IconInput icon={<SmartphoneIcon className="h-4 w-4" />}>
                  <Input
                    id="model"
                    placeholder="Enter model"
                    className="pl-9"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                  />
                </IconInput>
              </Field>
            </div>

            <Field>
              <Label htmlFor="serialNumber">Serial number</Label>
              <IconInput icon={<BarcodeIcon className="h-4 w-4" />}>
                <Input
                  id="serialNumber"
                  placeholder="Enter serial number"
                  className="pl-9"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                />
              </IconInput>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="purchaseDate">Purchase date</Label>
                <IconInput icon={<CalendarIcon className="h-4 w-4" />}>
                  <Input
                    id="purchaseDate"
                    type="date"
                    className="pl-9"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                  />
                </IconInput>
              </Field>
              {canSeeCost && (
                <Field>
                  <Label htmlFor="purchaseCost">
                    Purchase cost {requiredFields.includes('purchaseCost') && <Required />}
                  </Label>
                  <IconInput icon={<BanknoteIcon className="h-4 w-4" />}>
                    <Input
                      id="purchaseCost"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Enter amount"
                      className="pl-9"
                      required={requiredFields.includes('purchaseCost')}
                      value={purchaseCost}
                      onChange={(e) => setPurchaseCost(e.target.value)}
                    />
                  </IconInput>
                </Field>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <SectionHeader number={2} title="Supplier & Warranty" />

            <Field>
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="supplier">Supplier</Label>
                {canQuickCreateSupplier && (
                  <button
                    type="button"
                    onClick={() => setQuickCreateOpen('supplier')}
                    className="text-xs font-medium text-gold-dark hover:underline"
                  >
                    + New supplier
                  </button>
                )}
              </div>
              <IconInput icon={<UserIcon className="h-4 w-4" />}>
                <Select id="supplier" className="pl-9" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
                  <option value="">Select supplier</option>
                  {(suppliers ?? [])
                    .filter((s) => s.isActive || s.name === supplier)
                    .map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                </Select>
              </IconInput>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="warrantyStartDate">
                  Warranty start {requiredFields.includes('warrantyStartDate') && <Required />}
                </Label>
                <IconInput icon={<CalendarIcon className="h-4 w-4" />}>
                  <Input
                    id="warrantyStartDate"
                    type="date"
                    className="pl-9"
                    required={requiredFields.includes('warrantyStartDate')}
                    value={warrantyStartDate}
                    onChange={(e) => setWarrantyStartDate(e.target.value)}
                  />
                </IconInput>
              </Field>
              <Field>
                <Label htmlFor="warrantyEndDate">
                  Warranty end {requiredFields.includes('warrantyEndDate') && <Required />}
                </Label>
                <IconInput icon={<CalendarIcon className="h-4 w-4" />}>
                  <Input
                    id="warrantyEndDate"
                    type="date"
                    className="pl-9"
                    required={requiredFields.includes('warrantyEndDate')}
                    value={warrantyEndDate}
                    onChange={(e) => setWarrantyEndDate(e.target.value)}
                  />
                </IconInput>
              </Field>
            </div>

            <Field>
              <Label htmlFor="warrantyProvider">
                Warranty provider {requiredFields.includes('warrantyProvider') && <Required />}
              </Label>
              <IconInput icon={<ShieldIcon className="h-4 w-4" />}>
                <Input
                  id="warrantyProvider"
                  placeholder="Enter warranty provider"
                  className="pl-9"
                  required={requiredFields.includes('warrantyProvider')}
                  value={warrantyProvider}
                  onChange={(e) => setWarrantyProvider(e.target.value)}
                />
              </IconInput>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="usefulLifeMonths">
                  Useful life (months) {requiredFields.includes('usefulLifeMonths') && <Required />}
                </Label>
                <IconInput icon={<ClockIcon className="h-4 w-4" />}>
                  <Input
                    id="usefulLifeMonths"
                    type="number"
                    min="0"
                    placeholder="Enter useful life in months"
                    className="pl-9"
                    required={requiredFields.includes('usefulLifeMonths')}
                    value={usefulLifeMonths}
                    onChange={(e) => setUsefulLifeMonths(e.target.value)}
                  />
                </IconInput>
              </Field>
              <Field>
                <Label htmlFor="salvageValue">
                  Salvage value {requiredFields.includes('salvageValue') && <Required />}
                </Label>
                <IconInput icon={<BanknoteIcon className="h-4 w-4" />}>
                  <Input
                    id="salvageValue"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Enter salvage value"
                    className="pl-9"
                    required={requiredFields.includes('salvageValue')}
                    value={salvageValue}
                    onChange={(e) => setSalvageValue(e.target.value)}
                  />
                </IconInput>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="depreciationMethod">
                  Depreciation method {requiredFields.includes('depreciationMethod') && <Required />}
                </Label>
                <IconInput icon={<LayersIcon className="h-4 w-4" />}>
                  <Select
                    id="depreciationMethod"
                    className="pl-9"
                    required={requiredFields.includes('depreciationMethod')}
                    value={depreciationMethod}
                    onChange={(e) => setDepreciationMethod(e.target.value as '' | DepreciationMethod)}
                  >
                    <option value="">Use system default</option>
                    <option value="STRAIGHT_LINE">Straight-line</option>
                    <option value="REDUCING_BALANCE">Reducing balance</option>
                  </Select>
                </IconInput>
              </Field>
              {depreciationMethod === 'REDUCING_BALANCE' && (
                <Field>
                  <Label htmlFor="depreciationRate">Annual rate (%)</Label>
                  <IconInput icon={<LayersIcon className="h-4 w-4" />}>
                    <Input
                      id="depreciationRate"
                      type="number"
                      min="0"
                      max="99.99"
                      step="0.01"
                      className="pl-9"
                      value={depreciationRate}
                      onChange={(e) => setDepreciationRate(e.target.value)}
                    />
                  </IconInput>
                </Field>
              )}
            </div>

            <Field>
              <Label htmlFor="condition">Condition</Label>
              <IconInput icon={<HeartIcon className="h-4 w-4" />}>
                <Select id="condition" className="pl-9" value={condition} onChange={(e) => setCondition(e.target.value as AssetCondition)}>
                  {CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </IconInput>
            </Field>

            <Field>
              <Label htmlFor="conditionNote">Condition note</Label>
              <IconInput icon={<FileTextIcon className="h-4 w-4" />} align="top">
                <Textarea
                  id="conditionNote"
                  rows={2}
                  placeholder="Describe the specific condition or fault, e.g. &quot;screen cracked, bottom-right corner&quot;…"
                  className="pl-9"
                  value={conditionNote}
                  onChange={(e) => setConditionNote(e.target.value)}
                />
              </IconInput>
            </Field>

            <Field>
              <Label htmlFor="notes">Notes</Label>
              <IconInput icon={<FileTextIcon className="h-4 w-4" />} align="top">
                <Textarea
                  id="notes"
                  rows={3}
                  placeholder="Enter additional notes…"
                  className="pl-9"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </IconInput>
            </Field>

            <CustomFieldInputs
              sectionNumber={3}
              definitions={customFieldDefs ?? []}
              values={customFieldValues}
              onChange={(fieldId, value) => setCustomFieldValues((prev) => ({ ...prev, [fieldId]: value }))}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => router.push('/assets')}>
                <XIcon className="h-4 w-4" />
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                <SaveIcon className="h-4 w-4" />
                {submitting ? 'Saving…' : duplicateSource ? 'Create Duplicate' : 'Create Asset'}
              </Button>
            </div>
          </CardBody>
        </Card>
      </form>

      <QuickCreateCategoryModal
        kind="asset"
        open={quickCreateOpen === 'category'}
        onClose={() => setQuickCreateOpen(null)}
        onCreated={(category) => {
          refetchCategories();
          setCategoryId(category.id);
        }}
      />
      <QuickCreateLocationModal
        open={quickCreateOpen === 'location'}
        onClose={() => setQuickCreateOpen(null)}
        onCreated={(location) => {
          refetchLocations();
          setBranchId(location.branchId);
          setCurrentLocationId(location.id);
        }}
      />
      <QuickCreateSupplierModal
        open={quickCreateOpen === 'supplier'}
        onClose={() => setQuickCreateOpen(null)}
        onCreated={(newSupplier) => {
          refetchSuppliers();
          setSupplier(newSupplier.name);
        }}
      />
    </div>
  );
}
