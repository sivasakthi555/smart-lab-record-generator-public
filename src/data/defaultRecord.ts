import {
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_QUESTION_LAYOUT,
  LabRecord,
  QuestionItem,
} from '../types/labRecord';
import {
  createId,
  generateAimTemplate,
  generateResultTemplate,
  getTodayIsoDate,
} from '../utils/formatters';

/**
 * Creates a brand-new question.
 * Default output type is 'image' so upload controls appear immediately.
 */
export function createEmptyQuestion(): QuestionItem {
  return {
    id: createId('q'),
    description: '',
    sampleInput: '',
    expectedOutput: '',
    programCode: '',
    removeEmptyLines: true,
    outputType: 'image',
    outputText: '',
    outputImages: [],
    outputImageNames: [],
    imageSettings: { ...DEFAULT_IMAGE_SETTINGS },
    layout: { ...DEFAULT_QUESTION_LAYOUT },
  };
}

export function createEmptyRecord(initialRollNo = ''): LabRecord {
  return {
    id: createId('exp'),
    exNo: '',
    date: getTodayIsoDate(),
    title: '',
    programmingLanguage: 'Python',
    rollNo: initialRollNo,
    aim: '',
    aimIsManual: false,
    questions: [createEmptyQuestion()],
    result: '',
    resultIsManual: false,
    layoutSettings: { ...DEFAULT_LAYOUT_SETTINGS },
    updatedAt: new Date().toISOString(),
  };
}

/**
 * A realistic dark terminal SVG screenshot generator used for the sample
 * Question outputs so screenshot rendering & resizing can be previewed immediately.
 */
export function generateSampleTerminalSvgDataUrl(
  lines: string[] = [
    'Enter Capacity of bottle to fill:1250',
    ' Number of 250ml bottle required: 5',
  ],
  width = 460,
  height = 68,
): string {
  const escaped = lines
    .map(
      (line, idx) =>
        `<text x="12" y="${26 + idx * 24}" fill="#e2e5e9" font-family="Menlo, Consolas, monospace" font-size="16" xml:space="preserve">${line
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</text>`,
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#1e1f22"/>
  ${escaped}
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Sample experiment modeled directly after the user's reference PDF (PYLAB (7).pdf).
 */
export function createSampleRecord(): LabRecord {
  const language = 'Python' as const;
  const title = 'Operators in Python';
  return {
    id: 'sample_exp_02',
    exNo: '02',
    date: '2026-12-17',
    title,
    programmingLanguage: language,
    rollNo: '24CS001',
    aim: generateAimTemplate(language, title),
    aimIsManual: false,
    questions: [
      {
        id: 'sample_q1',
        description: `A bank wants to develop a simple ATM program that accepts two integer values from the user: the account balance and the withdrawal amount. Design a Python program that performs the following operations:
a. Calculate the sum, difference, product, division, modulus, floor division, and exponentiation of the two values.
b. Compare the account balance and withdrawal amount using operators such as >, <, ==, !=, >=, and <=.
c. Check whether the withdrawal amount is positive AND less than or equal to the account balance. Also check whether it is a multiple of 100 OR equal to the available balance.
d. Perform bitwise AND (&), OR (|), XOR (^), NOT (~), left shift (<<), and right shift (>>) on the two integer values.
Display the results of all operations with suitable messages.`,
        sampleInput: '',
        expectedOutput: '',
        removeEmptyLines: true,
        programCode: `bal=int(input("Enter Balance amount:"))
withdraw=int(input("Enter Withdrawal amount:"))
print("\\nArithmetic operations:-")
print("Sum:",bal+withdraw)
print("Difference:",bal-withdraw)
print("Product:",bal*withdraw)
print("Division:",bal/withdraw)
print("Modulus:",bal%withdraw)
print("Floor Division:",bal//withdraw)
print("Exponention:",bal**withdraw)
print("\\nComparison operations:-")
print(bal," > ",withdraw,":",bal>withdraw)
print(bal," < ",withdraw,":",bal<withdraw)
print(bal," == ",withdraw,":",bal==withdraw)
print(bal," != ",withdraw,":",bal!=withdraw)
print(bal," >= ",withdraw,":",bal>=withdraw)
print(bal," <= ",withdraw,":",bal<=withdraw)

print("\\n")
if withdraw>=0 and withdraw<=bal :
    print("withdrawal amount is positive AND less than or equal to the account balance.")
else:
    print("withdrawal amount is not positive OR not less than or equal to the account balance.")

if withdraw%100==0 or withdraw==bal :
    print("\\nwithdrawal amount is a multiple of 100 OR equal to the available balance.")
else:
    print("\\nwithdrawal amount is not a multiple of 100 AND not equal to the available balance.")
print("\\nBitwise operations:-")
print(bal," & ",withdraw,":",bal&withdraw)
print(bal," | ",withdraw,":",bal|withdraw)
print(bal," ^ ",withdraw,":",bal^withdraw)
print("~",bal,":",~bal," ~",withdraw,":",~withdraw)
print(bal,"<< 1:",bal<<1," ",withdraw,"<< 1:",withdraw<<1)
print(bal,">> 1:",bal>>1," ",withdraw,">> 1:",withdraw>>1)`,
        outputType: 'image',
        outputText: `Enter Balance amount:5
Enter Withdrawal amount:2

Arithmetic operations:-
Sum: 7
Difference: 3
Product: 10
Division: 2.5
Modulus: 1
Floor Division: 2
Exponention: 25`,
        outputImages: [
          generateSampleTerminalSvgDataUrl(
            [
              'Enter Balance amount:5',
              'Enter Withdrawal amount:2',
              '',
              'Arithmetic operations:-',
              'Sum: 7   Difference: 3   Product: 10',
              'Division: 2.5   Modulus: 1   Floor: 2   Exp: 25',
              '',
              'Comparison operations:-',
              '5 > 2: True   5 < 2: False   5 == 2: False',
              '5 != 2: True  5 >= 2: True   5 <= 2: False',
              '',
              'Bitwise operations:-',
              '5 & 2: 0   5 | 2: 7   5 ^ 2: 7',
              '5 << 1: 10  2 << 1: 4   5 >> 1: 2  2 >> 1: 1',
            ],
            540,
            360,
          ),
        ],
        outputImageNames: ['q1_terminal_output.svg'],
        imageSettings: { ...DEFAULT_IMAGE_SETTINGS },
        layout: { ...DEFAULT_QUESTION_LAYOUT },
      },
      {
        id: 'sample_q2',
        description:
          'Write a program to calculate the number of 250 ml bottles required to fill a given capacity.',
        sampleInput: 'Capacity of bottle to fill: 1250',
        expectedOutput: 'Number of 250ml bottle required: 5',
        removeEmptyLines: true,
        programCode: `capacity=int(input("Enter Capacity of bottle to fill:"))
print(" Number of 250ml bottle required:",capacity//250)`,
        outputType: 'image',
        outputText: '',
        outputImages: [generateSampleTerminalSvgDataUrl()],
        outputImageNames: ['sample_terminal_output.svg'],
        imageSettings: { ...DEFAULT_IMAGE_SETTINGS },
        layout: { ...DEFAULT_QUESTION_LAYOUT },
      },
      {
        id: 'sample_q3',
        description: `Write a program to read the age of a person, calculate the ticket price and display the ticket category based on the following rules:
• Age is below 12, ticket price = 50%, print "Child Ticket"
• Age is from 12 to 59, ticket price = 100%, print "Adult Ticket"
• Age is 60 and above, ticket price = 40%, print "Senior Citizen Ticket"`,
        sampleInput: '',
        expectedOutput: '',
        removeEmptyLines: true,
        programCode: `age=int(input("Enter Age:"))
price=int(input("Enter Ticket price:Rs."))

if age<12:
    price=price-(price*0.5)
    print(" Ticket price = Rs.",price,"Category:Child Ticket")

elif age>=12 and age<=59:
    print(" Ticket price = Rs.",price,"Category:Adult Ticket")

elif age>=60:
    price=price-(0.4*price)
    print("Ticket price = Rs.",price,"Category:Senior Citizen Ticket")

else :
    print("Invalid input ")`,
        outputType: 'image',
        outputText: `Enter Age:25
Enter Ticket price:Rs.300
 Ticket price = Rs. 300 Category:Adult Ticket`,
        outputImages: [
          generateSampleTerminalSvgDataUrl(
            [
              'Enter Age:25',
              'Enter Ticket price:Rs.300',
              ' Ticket price = Rs. 300 Category:Adult Ticket',
            ],
            470,
            92,
          ),
        ],
        outputImageNames: ['q3_terminal_output.svg'],
        imageSettings: { ...DEFAULT_IMAGE_SETTINGS },
        layout: { ...DEFAULT_QUESTION_LAYOUT },
      },
    ],
    result: generateResultTemplate(language, title),
    resultIsManual: false,
    layoutSettings: { ...DEFAULT_LAYOUT_SETTINGS },
    updatedAt: new Date().toISOString(),
  };
}
