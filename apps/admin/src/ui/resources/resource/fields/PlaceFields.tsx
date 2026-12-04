import { PLACE_KINDS, type Place } from "@srb/contracts";
import type { FieldErrors } from "@/types/form";
import type { FormMode } from "@/types/resource";
import { enumOptions } from "@/services/resources/labels";
import { NumberField, SelectField, TextArea, TextField } from "@/ui/form/Field";
import { IdField, Section } from "@/ui/resources/resource/fields/Section";
import { SerbianSection, SrArea, SrText } from "@/ui/resources/resource/fields/Serbian";

type PlaceFieldsProps = { entity: Partial<Place> | null; errors: FieldErrors; mode: FormMode };

const KIND_OPTIONS = enumOptions(PLACE_KINDS);

export default function PlaceFields({ entity, errors, mode }: PlaceFieldsProps) {
  const sr = entity?.translations?.sr;

  return (
    <>
      <Section title="Basics">
        <IdField mode={mode} id={entity?.id} error={errors.id} example="studenica" />
        <TextField name="name" label="Name" defaultValue={entity?.name} error={errors.name} />
        <SelectField name="kind" label="Kind" options={KIND_OPTIONS} defaultValue={entity?.kind} error={errors.kind} />
        <NumberField name="fromYear" label="From year" step="integer" defaultValue={entity?.fromYear} error={errors.fromYear} />
        <NumberField name="toYear" label="To year" step="integer" defaultValue={entity?.toYear} error={errors.toYear} />
        <NumberField name="lon" label="Longitude" step="decimal" defaultValue={entity?.lon} error={errors.lon} />
        <NumberField name="lat" label="Latitude" step="decimal" defaultValue={entity?.lat} error={errors.lat} />
        <TextArea name="description" label="Description" defaultValue={entity?.description} error={errors.description} rows={4} />
      </Section>

      <SerbianSection>
        <SrText field="name" label="Name" value={sr?.name} errors={errors} />
        <SrArea field="description" label="Description" value={sr?.description} errors={errors} rows={4} />
      </SerbianSection>
    </>
  );
}
