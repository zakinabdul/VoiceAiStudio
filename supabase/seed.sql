-- Optional Development Seed Script for Business Communication Dashboard
-- Run ONLY in non-production environments if you want realistic Malayalam & English
-- sample records preloaded into Supabase for testing.
-- Replace :owner_user_id with a real auth.users UUID before executing in SQL Editor.

do $$
declare
  v_business_id uuid := '11111111-1111-4111-8111-111111111111';
  v_agent_id uuid := '22222222-2222-4222-8222-222222222222';
  v_cust_1 uuid := '33333333-3333-4333-8333-333333333301';
  v_cust_2 uuid := '33333333-3333-4333-8333-333333333302';
  v_cust_3 uuid := '33333333-3333-4333-8333-333333333303';
  v_call_1 uuid := '44444444-4444-4444-8444-444444444401';
  v_call_2 uuid := '44444444-4444-4444-8444-444444444402';
  v_call_3 uuid := '44444444-4444-4444-8444-444444444403';
  v_lead_1 uuid := '55555555-5555-4555-8555-555555555501';
  v_lead_2 uuid := '55555555-5555-4555-8555-555555555502';
begin
  insert into public.businesses (id, name, industry, address, phone, email, website)
  values (
    v_business_id,
    'Malabar Dental & Implant Centre',
    'Healthcare / Dental Clinic',
    'MG Road, Kochi, Kerala 682016',
    '+91 484 235 8900',
    'care@malabardental.example',
    'https://malabardental.example'
  ) on conflict (id) do nothing;

  insert into public.agents (
    id, business_id, provider, provider_agent_id, name, status, supported_languages, configuration
  ) values (
    v_agent_id,
    v_business_id,
    'sarvam',
    'Dental-Clin-c55beddd-db1c',
    'Malabar Clinic AI Receptionist',
    'active',
    array['Malayalam', 'English'],
    '{
      "business_name": "Malabar Dental & Implant Centre",
      "business_description": "Bilingual Malayalam and English AI phone receptionist handling appointment requests, pricing enquiries, and post-treatment follow-ups.",
      "business_location": "MG Road, Ernakulam, Kochi, Kerala",
      "operating_hours": "Mon-Sat 9:00 AM - 7:30 PM IST",
      "services_offered": ["Root Canal Treatment", "Dental Implants", "Orthodontics & Aligners", "Pediatric Dentistry"],
      "faqs": [
        {"question": "Do you have Sunday consultations?", "answer": "Emergency consultations are available by prior booking on Sundays."},
        {"question": "What languages does the receptionist support?", "answer": "Malayalam and English."}
      ],
      "contact_info": {"phone": "+91 484 235 8900", "email": "care@malabardental.example"}
    }'::jsonb
  ) on conflict (id) do nothing;

  insert into public.customers (id, business_id, name, phone, email, location, tags, status, notes, first_interaction_at, last_interaction_at, total_calls)
  values
    (v_cust_1, v_business_id, 'Anjali Menon', '+919847011223', 'anjali.menon@example.com', 'Kakkanad, Kochi', array['new-patient', 'implant'], 'vip', 'Prefers Malayalam communication in morning slots.', now() - interval '3 days', now() - interval '2 hours', 2),
    (v_cust_2, v_business_id, 'Rahul Nair', '+919895122334', null, 'Edappally, Kochi', array['pricing'], 'active', 'Requested alignment consultation pricing.', now() - interval '1 day', now() - interval '6 hours', 1),
    (v_cust_3, v_business_id, 'Fathima Beevi', '+919447233445', null, 'Aluva, Ernakulam', array['follow-up'], 'active', null, now() - interval '5 hours', now() - interval '5 hours', 1)
  on conflict (id) do nothing;

  insert into public.calls (
    id, business_id, agent_id, provider, provider_call_id, provider_interaction_id,
    customer_id, customer_phone, direction, language, start_time, end_time, duration_seconds,
    status, category, outcome, summary, transcript, follow_up_required
  ) values
    (
      v_call_1, v_business_id, v_agent_id, 'sarvam', 'int_seed_001', 'int_seed_001',
      v_cust_1, '+919847011223', 'incoming', 'Malayalam',
      now() - interval '2 hours' - interval '145 seconds', now() - interval '2 hours', 145,
      'completed', 'appointment_request', 'appointment_requested',
      'Customer called in Malayalam requesting a dental implant consultation for Saturday morning.',
      '[
        {"role":"agent","en_text":"Namaskaram! Welcome to Malabar Dental Centre. How can I help you today?","indic_text":"നമസ്കാരം! മലബാർ ഡെന്റൽ സെന്ററിലേക്ക് സ്വാഗതം. എനിക്ക് എങ്ങനെ സഹായിക്കാം?"},
        {"role":"user","en_text":"I would like to book an appointment for a dental implant consultation this Saturday.","indic_text":"ഈ ശനിയാഴ്ച ഡെന്റൽ ഇംപ്ലാന്റ് കൺസൾട്ടേഷനായി ഒരു അപ്പോയിന്റ്മെന്റ് ബുക്ക് ചെയ്യണം."},
        {"role":"agent","en_text":"Sure, we have slots at 10:30 AM and 12:00 PM on Saturday. Shall I note your request for 10:30 AM?","indic_text":"തീർച്ചയായും, ശനിയാഴ്ച രാവിലെ 10:30-നും 12:00-നും സ്ലോട്ടുകൾ ഉണ്ട്. 10:30-ന് ബുക്ക് ചെയ്യട്ടെ?"}
      ]'::jsonb,
      true
    ),
    (
      v_call_2, v_business_id, v_agent_id, 'sarvam', 'int_seed_002', 'int_seed_002',
      v_cust_2, '+919895122334', 'incoming', 'English',
      now() - interval '6 hours' - interval '92 seconds', now() - interval '6 hours', 92,
      'completed', 'pricing_enquiry', 'enquiry_received',
      'Asked about clear aligner package pricing and EMI options.',
      '[
        {"role":"agent","en_text":"Hello! Malabar Dental Centre receptionist speaking. How may I assist you?","indic_text":null},
        {"role":"user","en_text":"Hi, what is the starting price for clear aligners and do you offer monthly installments?","indic_text":null}
      ]'::jsonb,
      true
    ),
    (
      v_call_3, v_business_id, v_agent_id, 'sarvam', 'int_seed_003', 'int_seed_003',
      v_cust_3, '+919447233445', 'outgoing', 'Malayalam',
      now() - interval '5 hours', now() - interval '5 hours', 0,
      'no_answer', 'general_enquiry', 'unresolved',
      'Outbound appointment confirmation call was not answered.',
      null,
      true
    )
  on conflict (id) do nothing;

  insert into public.leads (id, business_id, customer_id, call_id, category, summary, source, status, priority, next_follow_up_at)
  values
    (v_lead_1, v_business_id, v_cust_1, v_call_1, 'appointment_request', 'Dental implant consultation requested for Saturday 10:30 AM', 'ai_voice_call', 'follow_up_required', 'high', now() + interval '4 hours'),
    (v_lead_2, v_business_id, v_cust_2, v_call_2, 'pricing_enquiry', 'Interested in clear aligners pricing & EMI brochure', 'ai_voice_call', 'new', 'medium', now() + interval '1 day')
  on conflict (id) do nothing;

  insert into public.follow_up_tasks (business_id, customer_id, lead_id, call_id, title, description, due_date, priority, status)
  values
    (v_business_id, v_cust_1, v_lead_1, v_call_1, 'Confirm Saturday 10:30 AM implant slot', 'Call Anjali back or confirm via WhatsApp with doctor availability.', now() + interval '3 hours', 'high', 'pending'),
    (v_business_id, v_cust_2, v_lead_2, v_call_2, 'Share aligner treatment pricing sheet', 'Send clear aligner consultation breakdown.', now() + interval '1 day', 'medium', 'pending'),
    (v_business_id, v_cust_3, null, v_call_3, 'Retry appointment confirmation call', 'Outbound confirmation attempt went unanswered.', now() - interval '2 hours', 'high', 'overdue')
  on conflict do nothing;
end $$;
