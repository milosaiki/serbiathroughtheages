import type { City } from "@srb/contracts";
import type { FieldErrors } from "@/types/form";
import type { FormMode } from "@/types/resource";
import { NumberField, TextField } from "@/ui/form/Field";
import { IdField, Section } from "@/ui/resources/resource/fields/Section";
import { SerbianSection, SrText } from "@/ui/resources/resource/fields/Serbian";

type CityFieldsProps = { entity: City | null; errors: FieldErrors; mode: FormMode };

export default function CityFields({ entity, errors, mode }: CityFieldsProps) {
  return (
    <>
      <Section title="Basics">
        <IdField mode={mode} id={entity?.id} error={errors.id} example="belgrade" />
        <TextField name="name" label="Name" defaultValue={entity?.name} error={errors.name} />
        <NumberField name="lon" label="Longitude" step="decimal" defaultValue={entity?.lon} error={errors.lon} />
        <NumberField name="lat" label="Latitude" step="decimal" defaultValue={entity?.lat} error={errors.lat} />
      </Section>

      <SerbianSection>
        <SrText field="name" label="Name" value={entity?.translations?.sr?.name} errors={errors} />
      </SerbianSection>
    </>
  );
}
