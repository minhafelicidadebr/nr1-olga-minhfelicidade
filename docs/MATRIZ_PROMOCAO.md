# MATRIZ DE PROMOÇÃO DOS SERVIÇOS — PulsoLab NR-1

## O que pode ser vendido e quando

| Serviço                            | Pode promover agora? | Dados reais? | Condições                            |
| ---------------------------------- | -------------------- | ------------ | ------------------------------------ |
| Diagnóstico Executivo de Prontidão | ✅ Sim               | Não          | contrato, escopo, claims prudentes   |
| Sprint de Governança e Implantação | ✅ Sim               | Não          | dados sintéticos/documentais         |
| Buyer Trust & Procurement Pack     | ✅ Sim               | Não          | revisão jurídica e de segurança      |
| Workshop de Arquitetura NR-1       | ✅ Sim               | Não          | sem diagnóstico real                 |
| Design Partner Sintético           | ✅ Sim               | Não          | ambiente demo e contrato de codesign |
| Preparação de Piloto               | ✅ Sim               | Não          | sem campanha real                    |
| Treinamento de Administradores     | ✅ Sim               | Não          | ambiente staging/demo                |
| Piloto Controlado                  | ⏳ Não ainda         | Sim          | release check verde e gates G0-G5    |
| SaaS Assistido                     | ⏳ Não ainda         | Sim          | piloto + billing live + CS           |
| Self-service amplo                 | ⛔ Não               | Sim          | escala, SLOs, incidentes comprovados |

---

## Sequência comercial

1. Discovery
2. Diagnóstico de Prontidão
3. Sprint de Governança
4. Design Partner Sintético
5. Preparação de Piloto
6. Conselho de Release
7. Piloto Controlado
8. SaaS Assistido
9. Contrato anual
10. Expansão

---

## Pacote comercial mínimo (por serviço)

- [ ] One-page da oferta
- [ ] Escopo detalhado
- [ ] Cronograma
- [ ] Entregáveis
- [ ] Limites (o que NÃO está incluído)
- [ ] Responsabilidades (RACI simplificada)
- [ ] Preço
- [ ] Contrato
- [ ] DPA (quando aplicável)
- [ ] Success Plan
- [ ] Evidência de ambiente (screenshots/demo)
- [ ] Política de claims (permitidos/proibidos)
- [ ] FAQ de segurança

---

## Claims

### Permitidos agora

- "plataforma em pré-lançamento operacional controlado"
- "ambiente demonstrativo com dados sintéticos"
- "apoia a estruturação da gestão"
- "jornada assistida de prontidão e governança"
- "módulos em validação operacional"
- "pilotos condicionados a gates"

### Proibidos agora

- "conformidade garantida"
- "PGR automático"
- "laudo automático"
- "100% anônimo"
- "SLA enterprise"
- "produção validada"
- "pronto para qualquer empresa"
- "elimina risco"
- "IA sem erro"

---

## Implementação no código

A landing page (`/`) e a página de planos (`/pricing`) já refletem os claims
permitidos. O `StageBanner.tsx` exibe permanentemente o estado "DEMO SINTÉTICA"
enquanto `productStage() === 'demo_sintetica'`. A transição para "piloto" ou
"producao" é controlada por variável de ambiente (`VITE_PRODUCT_STAGE`).
