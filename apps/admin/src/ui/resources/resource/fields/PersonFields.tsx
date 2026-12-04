import { DYNASTIES, type Person, type Relation } from "@srb/contracts";
import type { FieldErrors } from "@/types/form";
import type { FormMode, ReferenceOptions } from "@/types/resource";
import Repeater from "@/components/repeater/Repeater";
import { enumOptions } from "@/services/resources/labels";
import { NumberField, SelectField, TextArea, TextField } from "@/ui/form/Field";
import { IdField, Section } from "@/ui/resources/resource/fields/Section";
import { SerbianSection, SrArea, SrText, srName } from "@/ui/resources/resource/fields/Serbian";

type PersonFieldsProps = { entity: Partial<Person> | null; options: ReferenceOptions; errors: FieldErrors; mode: FormMode };

const DYNASTY_OPTIONS = enumOptions(DYNASTIES);
const PEOPLE_LIST = "people-ids";

export default function PersonFields({ entity, options, errors, mode }: PersonFieldsProps) {
  const sr = entity?.translations?.sr;

  return (
    <>
      <datalist id={PEOPLE_LIST}>
        {options.people.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </datalist>

      <Section title="Basics">
        <IdField mode={mode} id={entity?.id} error={errors.id} example="stefan-nemanja" />
        <TextField name="name" label="Name" defaultValue={entity?.name} error={errors.name} />
        <TextField name="nameCyr" label="Name in Cyrillic" defaultValue={entity?.nameCyr} error={errors.nameCyr} lang="sr-Cyrl" />
        <TextField name="title" label="Title" defaultValue={entity?.title} error={errors.title} />
        <SelectField name="dynasty" label="Dynasty" options={DYNASTY_OPTIONS} defaultValue={entity?.dynasty} error={errors.dynasty} />
        <TextField name="reignLabel" label="Reign label" defaultValue={entity?.reignLabel} error={errors.reignLabel} hint="As displayed, e.g. 1166–1196" />
        <TextField name="life" label="Life" defaultValue={entity?.life} error={errors.life} hint="e.g. c. 1113–1199" />
        <TextArea name="bio" label="Biography" defaultValue={entity?.bio} error={errors.bio} rows={6} />
      </Section>

      <Section title="Reign ranges">
        <Repeater<[number, number]>
          name="reignRanges"
          legend="Years on the throne"
          itemLabel="range"
          hint="Used to place the person on the timeline. Leave empty if they never reigned."
          items={entity?.reignRanges ?? []}
          error={errors.reignRanges}
          rowErrors={(row) => errors[row]}
          renderRow={(item, row) => (
            <>
              <NumberField name={`${row}.0`} label="From" step="integer" defaultValue={item?.[0]} error={errors[`${row}.0`]} />
              <NumberField name={`${row}.1`} label="To" step="integer" defaultValue={item?.[1]} error={errors[`${row}.1`]} />
            </>
          )}
        />
      </Section>

      <Section title="Facts and relations">
        <Repeater<string>
          name="facts"
          legend="Facts"
          itemLabel="fact"
          items={entity?.facts ?? []}
          error={errors.facts}
          renderRow={(item, row) => <TextField name={row} label="Fact" defaultValue={item} error={errors[row]} wide />}
        />
        <Repeater<Relation>
          name="relations"
          legend="Relations"
          itemLabel="relation"
          hint="Values are usually person ids (suggested as you type) so the site can link them."
          items={entity?.relations ?? []}
          error={errors.relations}
          renderRow={(item, row) => (
            <>
              <TextField name={`${row}.label`} label="Label" defaultValue={item?.label} error={errors[`${row}.label`]} hint="e.g. Sons, Spouse" />
              <Repeater<string>
                nested
                name={`${row}.values`}
                legend="Values"
                itemLabel="value"
                items={item?.values ?? [""]}
                error={errors[`${row}.values`]}
                renderRow={(value, valueRow) => <TextField name={valueRow} label="Value" defaultValue={value} error={errors[valueRow]} list={PEOPLE_LIST} wide />}
              />
            </>
          )}
        />
      </Section>

      <SerbianSection>
        <SrText field="name" label="Name" value={sr?.name} errors={errors} hint="Empty uses the Cyrillic name above." />
        <SrText field="title" label="Title" value={sr?.title} errors={errors} />
        <SrText field="reignLabel" label="Reign label" value={sr?.reignLabel} errors={errors} />
        <SrText field="life" label="Life" value={sr?.life} errors={errors} />
        <SrArea field="bio" label="Biography" value={sr?.bio} errors={errors} rows={6} />
        <Repeater<string>
          name={srName("facts")}
          legend="Facts"
          itemLabel="fact"
          hint="When this list has any facts it replaces the English list as a whole."
          items={sr?.facts ?? []}
          error={errors[srName("facts")]}
          renderRow={(item, row) => <TextField name={row} label="Fact" defaultValue={item} error={errors[row]} lang="sr-Cyrl" wide />}
        />
        <Repeater<Relation>
          name={srName("relations")}
          legend="Relations"
          itemLabel="relation"
          hint="When this list has any relations it replaces the English list as a whole. Keep person ids as they are."
          items={sr?.relations ?? []}
          error={errors[srName("relations")]}
          renderRow={(item, row) => (
            <>
              <TextField name={`${row}.label`} label="Label" defaultValue={item?.label} error={errors[`${row}.label`]} lang="sr-Cyrl" />
              <Repeater<string>
                nested
                name={`${row}.values`}
                legend="Values"
                itemLabel="value"
                items={item?.values ?? [""]}
                error={errors[`${row}.values`]}
                renderRow={(value, valueRow) => <TextField name={valueRow} label="Value" defaultValue={value} error={errors[valueRow]} list={PEOPLE_LIST} lang="sr-Cyrl" wide />}
              />
            </>
          )}
        />
      </SerbianSection>
    </>
  );
}
