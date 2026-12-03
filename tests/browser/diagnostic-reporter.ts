import type {Reporter,TestCase,TestResult} from '@playwright/test/reporter';
export default class DiagnosticReporter implements Reporter{
 onTestEnd(test:TestCase,result:TestResult){
  if(result.status!=='passed'&&result.status!=='skipped'){
   console.error('ER_BROWSER_FAILURE '+test.title+' ['+result.status+']');
   for(const error of result.errors)console.error(error.message||error.stack||'Unknown error');
  }
 }
}
