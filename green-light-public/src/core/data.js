export const seedData = {
  trial: { id:'trial-1', name:'Example Trial GL-101', protocolVersion:'v4', consentVersion:'v3', plannedFirstVisitDate:'2027-01-15' },
  sites: [
    { id:'lagos-04', name:'Lagos Site 04', city:'Lagos', owner:'Amara Okafor', plannedStart:'2027-01-15', protocolVersion:'v4' },
    { id:'abuja-07', name:'Abuja Site 07', city:'Abuja', owner:'Bello Musa', plannedStart:'2027-01-20', protocolVersion:'v4' },
    { id:'kano-12', name:'Kano Site 12', city:'Kano', owner:'Chidi Eze', plannedStart:'2027-01-25', protocolVersion:'v4' }
  ],
  people: [
    { id:'p-lagos-doctor', siteId:'lagos-04', name:'Dr Ngozi Ade', delegatedTasks:['medical assessment'], requiredSystem:'EDC' },
    { id:'p-abuja-nurse', siteId:'abuja-07', name:'Nurse Fatima Bello', delegatedTasks:['consent support'], requiredSystem:'EDC' },
    { id:'p-kano-doctor', siteId:'kano-12', name:'Dr Yusuf Ali', delegatedTasks:['medical assessment'], requiredSystem:'EDC' }
  ],
  records: [
    // Lagos: training missing/expired, ethics v3 vs v4, consent page v2 vs approved v3, equipment expiry, no access. Contract/budget pass.
    { id:'lagos-delegation', siteId:'lagos-04', type:'delegation', title:'Delegation log', personId:'p-lagos-doctor', task:'medical assessment', owner:'Amara Okafor', dueDate:'2026-12-20', link:'jira:GL-104' },
    { id:'lagos-training', siteId:'lagos-04', type:'training', title:'Protocol training record', personId:'p-lagos-doctor', task:'medical assessment', expiryDate:'2026-12-31', protocolVersion:'v4', owner:'Training lead', dueDate:'2026-12-20', link:'jira:GL-105' },
    { id:'lagos-ethics', siteId:'lagos-04', type:'ethics', title:'Ethics approval', protocolVersion:'v3', owner:'Regulatory lead', dueDate:'2026-12-22', link:'jira:GL-106' },
    { id:'lagos-consent-approved', siteId:'lagos-04', type:'consentApproved', title:'Approved consent version', version:'v3', owner:'Regulatory lead', dueDate:'2026-12-22', link:'jira:GL-107' },
    { id:'lagos-consent-page', siteId:'lagos-04', type:'consentPage', title:'Confluence consent page', version:'v2', owner:'Site coordinator', dueDate:'2026-12-21', link:'confluence:consent-lagos' },
    { id:'lagos-contract', siteId:'lagos-04', type:'contract', title:'Site contract', status:'signed', owner:'Contracts lead', dueDate:'2026-12-18', link:'jira:GL-108' },
    { id:'lagos-budget', siteId:'lagos-04', type:'budget', title:'Budget approval', status:'approved', owner:'Finance lead', dueDate:'2026-12-18', link:'jira:GL-109' },
    { id:'lagos-equipment', siteId:'lagos-04', type:'equipment', title:'Centrifuge calibration', expiryDate:'2027-01-10', owner:'Lab manager', dueDate:'2027-01-05', link:'jira:GL-110' },
    { id:'lagos-access', siteId:'lagos-04', type:'access', title:'EDC access record', personId:'p-lagos-doctor', system:'EDC', status:'missing', owner:'Systems lead', dueDate:'2026-12-23', link:'jira:GL-111' },

    // Abuja: contract signed budget open, lab expiry close with decision memory exception.
    { id:'abuja-delegation', siteId:'abuja-07', type:'delegation', title:'Delegation log', personId:'p-abuja-nurse', task:'consent support', owner:'Bello Musa', dueDate:'2026-12-20', link:'jira:GL-204' },
    { id:'abuja-training', siteId:'abuja-07', type:'training', title:'Protocol training record', personId:'p-abuja-nurse', task:'consent support', expiryDate:'2027-06-30', protocolVersion:'v4', owner:'Training lead', dueDate:'2026-12-20', link:'jira:GL-205' },
    { id:'abuja-ethics', siteId:'abuja-07', type:'ethics', title:'Ethics approval', protocolVersion:'v4', owner:'Regulatory lead', dueDate:'2026-12-22', link:'jira:GL-206' },
    { id:'abuja-consent-approved', siteId:'abuja-07', type:'consentApproved', title:'Approved consent version', version:'v3', owner:'Regulatory lead', dueDate:'2026-12-22', link:'jira:GL-207' },
    { id:'abuja-consent-page', siteId:'abuja-07', type:'consentPage', title:'Confluence consent page', version:'v3', owner:'Site coordinator', dueDate:'2026-12-21', link:'confluence:consent-abuja' },
    { id:'abuja-contract', siteId:'abuja-07', type:'contract', title:'Site contract', status:'signed', signedDate:'2026-12-01', owner:'Contracts lead', dueDate:'2026-12-18', link:'jira:GL-208' },
    { id:'abuja-budget', siteId:'abuja-07', type:'budget', title:'Budget approval', status:'open', owner:'Finance lead', dueDate:'2026-12-18', link:'jira:GL-209' },
    { id:'abuja-lab', siteId:'abuja-07', type:'lab', title:'Lab certificate', expiryDate:'2027-01-23', normalRanges:true, owner:'Lab manager', dueDate:'2027-01-10', link:'jira:GL-210' },
    { id:'abuja-access', siteId:'abuja-07', type:'access', title:'EDC access record', personId:'p-abuja-nurse', system:'EDC', status:'active', owner:'Systems lead', dueDate:'2026-12-23', link:'jira:GL-211' },

    // Kano: all pass.
    { id:'kano-delegation', siteId:'kano-12', type:'delegation', title:'Delegation log', personId:'p-kano-doctor', task:'medical assessment', owner:'Chidi Eze', dueDate:'2026-12-20', link:'jira:GL-304' },
    { id:'kano-training', siteId:'kano-12', type:'training', title:'Protocol training record', personId:'p-kano-doctor', task:'medical assessment', expiryDate:'2027-06-30', protocolVersion:'v4', owner:'Training lead', dueDate:'2026-12-20', link:'jira:GL-305' },
    { id:'kano-ethics', siteId:'kano-12', type:'ethics', title:'Ethics approval', protocolVersion:'v4', owner:'Regulatory lead', dueDate:'2026-12-22', link:'jira:GL-306' },
    { id:'kano-consent-approved', siteId:'kano-12', type:'consentApproved', title:'Approved consent version', version:'v3', owner:'Regulatory lead', dueDate:'2026-12-22', link:'jira:GL-307' },
    { id:'kano-consent-page', siteId:'kano-12', type:'consentPage', title:'Confluence consent page', version:'v3', owner:'Site coordinator', dueDate:'2026-12-21', link:'confluence:consent-kano' },
    { id:'kano-contract', siteId:'kano-12', type:'contract', title:'Site contract', status:'signed', owner:'Contracts lead', dueDate:'2026-12-18', link:'jira:GL-308' },
    { id:'kano-budget', siteId:'kano-12', type:'budget', title:'Budget approval', status:'approved', owner:'Finance lead', dueDate:'2026-12-18', link:'jira:GL-309' },
    { id:'kano-lab', siteId:'kano-12', type:'lab', title:'Lab certificate', expiryDate:'2027-06-30', normalRanges:true, owner:'Lab manager', dueDate:'2027-01-10', link:'jira:GL-310' },
    { id:'kano-access', siteId:'kano-12', type:'access', title:'EDC access record', personId:'p-kano-doctor', system:'EDC', status:'active', owner:'Systems lead', dueDate:'2026-12-23', link:'jira:GL-311' }
  ],
  exceptions: [
    { id:'exc-abuja-lab', siteId:'abuja-07', ruleId:'lab-equipment-expiry', recordIds:['abuja-lab'], reason:'Renewal booked, certificate covers planned start, review before expiry.', acceptedBy:'Operations lead', acceptedAt:'2026-12-12', reviewDate:'2027-01-18', status:'active' }
  ],
  decisions: [],
  packs: [],
  audit: [{id:'audit-seed',at:'2026-12-12T00:00:00.000Z',actor:'Seed demo',action:'seeded',entityId:'trial-1',detail:'Seeded three fake sites. No patient data.'}],
  integration: {jiraProjectKey:'GL',jiraIssueType:'Task',confluenceSpaceId:'',confluenceSpaceKey:'GL',siteUrl:'https://your-site.atlassian.net'}
};
export function cloneSeed(){ return JSON.parse(JSON.stringify(seedData)); }
