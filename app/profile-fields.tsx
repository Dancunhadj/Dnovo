"use client";
import { useEffect, useRef, useState } from "react";
import {
  brazilianStates, clothingSizes, customerGoals, customerSexes, customerStyles, formatCpf, formatPhone, formatPostal,
  interestPieces, isValidCpf, premiumBrands, referralSources, shoeSizes, type CustomerProfile,
} from "../domain/customer";

function Choices({ name, list, selected, min = 1, max, onChange }: { name: string; list: readonly string[]; selected: string[]; min?: number; max?: number; onChange: (v: string[]) => void }) {
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.setCustomValidity(selected.length < min ? (min === 1 ? "Escolha pelo menos uma opção." : `Escolha ${min} opções.`) : "");
  }, [selected, min]);
  return (
    <div className="choice-grid">
      {list.map((option, index) => {
        const checked = selected.includes(option);
        return (
          <label key={option} className={"choice" + (checked ? " on" : "")}>
            <input ref={index === 0 ? first : undefined} type="checkbox" name={name} value={option} checked={checked} disabled={!checked && max !== undefined && selected.length >= max}
              onChange={(e) => onChange(e.target.checked ? [...selected, option] : selected.filter((v) => v !== option))} />
            {option}
          </label>
        );
      })}
    </div>
  );
}

/** Campos da ficha do cliente (cadastro e "Meus dados"). */
export function ProfileFields({ profile = {}, marketing = false }: { profile?: Partial<CustomerProfile>; marketing?: boolean }) {
  const [maxBirth] = useState(() => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10); });
  const [styles, setStyles] = useState<string[]>(profile.styles ?? []);
  const [brands, setBrands] = useState<string[]>(profile.brands ?? []);
  const [pieces, setPieces] = useState<string[]>(profile.pieces ?? []);
  const [address, setAddress] = useState({ street: profile.street ?? "", district: profile.district ?? "", city: profile.city ?? "", state: profile.state ?? "" });
  const set = (k: keyof typeof address) => (e: { target: { value: string } }) => setAddress({ ...address, [k]: e.target.value });

  async function lookup(cep: string) {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) return;
    try {
      const data = await (await fetch(`https://viacep.com.br/ws/${digits}/json/`)).json();
      if (data && !data.erro) setAddress((a) => ({ street: data.logradouro || a.street, district: data.bairro || a.district, city: data.localidade || a.city, state: data.uf || a.state }));
    } catch { /* preenchimento manual */ }
  }

  return (
    <>
      <fieldset className="profile-group fields">
        <legend>Dados pessoais</legend>
        <label>Telefone / WhatsApp<input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" pattern="\D*(\d\D*){10,11}" title="Telefone com DDD" defaultValue={formatPhone(profile.phone)} required /></label>
        <label>CPF<input name="cpf" inputMode="numeric" placeholder="000.000.000-00" defaultValue={formatCpf(profile.cpf)} required onChange={(e) => e.target.setCustomValidity(isValidCpf(e.target.value) ? "" : "Informe um CPF válido.")} /></label>
        <label>Sexo<select name="sex" defaultValue={profile.sex ?? ""} required><option value="" disabled>Escolha</option>{customerSexes.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Data de nascimento<input name="birthDate" type="date" autoComplete="bday" min="1915-01-01" max={maxBirth} defaultValue={profile.birthDate} required /></label>
      </fieldset>

      <fieldset className="profile-group fields">
        <legend>Endereço</legend>
        <label>CEP<input name="postal" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" pattern="\d{5}-?\d{3}" defaultValue={formatPostal(profile.postal)} onBlur={(e) => lookup(e.target.value)} required /></label>
        <label>Estado<select name="state" value={address.state} onChange={set("state")} required><option value="" disabled>UF</option>{brazilianStates.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="span-2">Rua<input name="street" autoComplete="address-line1" value={address.street} onChange={set("street")} required /></label>
        <label>Número<input name="number" defaultValue={profile.number} required /></label>
        <label>Complemento<input name="complement" autoComplete="address-line2" defaultValue={profile.complement} /></label>
        <label>Bairro<input name="district" value={address.district} onChange={set("district")} required /></label>
        <label>Cidade<input name="city" autoComplete="address-level2" value={address.city} onChange={set("city")} required /></label>
      </fieldset>

      <fieldset className="profile-group">
        <legend>Seu estilo <small>(até 3)</small></legend>
        <Choices name="styles" list={customerStyles} selected={styles} max={3} onChange={setStyles} />
      </fieldset>

      <fieldset className="profile-group">
        <legend>3 marcas preferidas <small>({brands.length}/3)</small></legend>
        <Choices name="brands" list={premiumBrands} selected={brands} min={3} max={3} onChange={setBrands} />
      </fieldset>

      <fieldset className="profile-group">
        <legend>Peças de maior interesse</legend>
        <Choices name="pieces" list={interestPieces} selected={pieces} onChange={setPieces} />
      </fieldset>

      <fieldset className="profile-group fields">
        <legend>Medidas e preferências</legend>
        <label>Tamanho de roupa<select name="clothingSize" defaultValue={profile.clothingSize ?? ""}><option value="">Prefiro não informar</option>{clothingSizes.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Número do calçado<select name="shoeSize" defaultValue={profile.shoeSize ?? ""}><option value="">Prefiro não informar</option>{shoeSizes.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Você quer<select name="goal" defaultValue={profile.goal ?? ""} required><option value="" disabled>Escolha</option>{customerGoals.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Como conheceu a D Novo<select name="referral" defaultValue={profile.referral ?? ""}><option value="">Escolha</option>{referralSources.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="check span-2"><input type="checkbox" name="marketing" defaultChecked={marketing} /> Aceito receber e-mails com novidades, lançamentos e ofertas da D Novo.</label>
        <label className="check span-2"><input type="checkbox" name="whatsappOptIn" defaultChecked={profile.whatsappOptIn} /> Aceito receber novidades pelo WhatsApp.</label>
      </fieldset>
    </>
  );
}
