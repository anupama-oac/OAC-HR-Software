/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-require-imports */
const MonthlyPayroll = require("../models/monthlyPayroll");
const AdvanceSalary = require("../models/advanceSalary");
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const authService = require('../utils/authService');

exports.savePayroll = async (req, res) => {
  const data = req.body.payrolls;
  try {
    const results = []; 
    for (const element of data) {
      const {
        userId, basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
        advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedFor, leaveDays, daysInMonth, leaveEncashment, leaveEncashmentAmount,
      } = element;

      // Save the payroll
      const monthlyPayroll = await MonthlyPayroll.create({
        userId, basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
        advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedFor, payedAt: new Date(), leaveDays, daysInMonth, leaveEncashment, leaveEncashmentAmount,
      });

      results.push(monthlyPayroll);
    }

    res.status(200).send({ message: "Payrolls saved successfully", payrolls: results });
  } catch (error) {
    res.status(500).send(error.message);
  }
}

exports.findPayroll = async (req, res) => {
   try {
    if (!req.query.search || req.query.search === 'undefined') {
      // Return unique payedFor values (panel headers)
      const months = await MonthlyPayroll.findAll({
        attributes: [
          [sequelize.fn('DISTINCT', sequelize.col('payedFor')), 'payedFor']
        ],
        where: { status: 'Locked' },
        order: [[sequelize.col('payedFor'), 'DESC']]
      });

      let monthList = months.map(m => m.payedFor);

      monthList.sort((a, b) => {
        const parseDate = (val) => new Date(val);
        return parseDate(b) - parseDate(a);
      });
      return res.json(monthList);
    }

    const payedFor = req.query.search;

    const monthlyPayroll = await MonthlyPayroll.findAll({
      where: { payedFor },
      order: [['id', 'DESC']]
    });

    const users = await authService.getAllActiveUsers(req.headers.authorization);
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const enriched = monthlyPayroll.map(mp => {
      const data = mp.toJSON ? mp.toJSON() : mp;
      data.user = userMap[data.userId] || { name: 'Unknown', empNo: '' };
      return data;
    });

    res.json(enriched);

  } catch (error) {
    console.error(error);
    res.status(500).send(error.message);
  }
}


exports.findPayrollByUser = async (req, res) => {
  let whereClause = { status: 'Locked', userId: req.params.id };
  let limit;
  let offset;
  if (req.query.search !== 'undefined' && req.query.search) {
    const searchTerm = req.query.search.replace(/\s+/g, '').trim().toLowerCase();
    whereClause = {
      [Op.and]: [
        {
          [Op.or]: [
            sequelize.where(
              sequelize.fn('LOWER', sequelize.fn('REPLACE', sequelize.col('payedFor'), ' ', '')),
              {
                [Op.like]: `%${searchTerm}%`
              }
            )
          ]
        },
        { status: 'Locked', userId: req.params.id },
      ]
    };
  }

  if (req.query.pageSize && req.query.page && req.query.pageSize !== 'undefined' && req.query.page !== 'undefined') {
    limit = parseInt(req.query.pageSize, 10);
    offset = (parseInt(req.query.page, 10) - 1) * limit;
  }

  try {
    const monthlyPayroll = await MonthlyPayroll.findAll({ 
      where: whereClause, limit: limit, offset: offset,
      order: [['id', 'DESC']]
    });
    const totalCount = await MonthlyPayroll.count({where: whereClause});
    const user = await authService.getUserById(req.params.id, req.headers.authorization);

    const enriched = monthlyPayroll.map(mp => {
      const data = mp.toJSON ? mp.toJSON() : mp;
      data.user = user || { name: 'Unknown', empNo: '' };
      return data;
    });

    if (req.query.page != 'undefined' && req.query.pageSize != 'undefined') {
      const response = {
        count: totalCount,
        items: enriched,
      };

      res.json(response);
    } else {
      res.json(enriched);
    }
  } catch (error) {
    res.status(500).send(error.message);
  }
}

exports.getPayrollByPayedFor = async (req, res) => {
  try {
    const { payedFor } = req.query;
    
    const monthlyPayroll = await MonthlyPayroll.findAll({ 
      where: { payedFor: payedFor },
      order: [['id', 'ASC']]
    });

    const users = await authService.getAllActiveUsers(req.headers.authorization);
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const enriched = monthlyPayroll.map(mp => {
      const data = mp.toJSON ? mp.toJSON() : mp;
      data.user = userMap[data.userId] || { name: 'Unknown', empNo: '' };
      return data;
    });

    return res.status(200).json(enriched);
  
  } catch (error) {
    res.status(500).send(error.message);
  }
}

exports.updatePayroll = async (req, res) => {
 const data = req.body.payrolls;

  // Validate input data
  if (!Array.isArray(data) || data.length === 0) {
    return res.send("Invalid payroll data provided." );
  }

  // Start a transaction
  const transaction = await sequelize.transaction();

  try {
    for (const payroll of data) {
      const {
        userId, basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
        advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedFor, payedAt, leaveDays, status = 'Added', leaveEncashment, leaveEncashmentAmount
      } = payroll;

      if (!userId || !payedFor) {
        throw new Error("Missing required fields: userId and payedFor are mandatory.");
      }

      const existingPayroll = await MonthlyPayroll.findOne({
        where: { userId, payedFor },
        transaction,
      });

      if (existingPayroll) {
        await existingPayroll.update(
          {
            basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
            advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedAt, leaveDays, status, leaveEncashment, leaveEncashmentAmount
          },
          { transaction }
        );
      } else {
        // Create new payroll record
        await MonthlyPayroll.create(
          {
            userId, basic, hra, conveyanceAllowance, lta, specialAllowance, ot, incentive, payOut, pfDeduction, esi, tds,
            advanceAmount, leaveDeduction, incentiveDeduction, toPay, payedFor, payedAt, leaveDays, status, leaveEncashment, leaveEncashmentAmount
          },
          { transaction }
        );
      }
    }

    // Commit transaction
    await transaction.commit();
    return res.status(200).json({ message: "Payrolls updated successfully." });
  } catch (error) {
    // Rollback transaction in case of error
    if (transaction) await transaction.rollback();
    return res.send(error.message);
  }
}

exports.findPayrollById = async (req, res) => {
  try {
    const monthlyPayroll = await MonthlyPayroll.findByPk(req.params.id);
    if (!monthlyPayroll) {
      return res.status(404).json({ message: 'Payroll not found' });
    }
    const data = monthlyPayroll.toJSON ? monthlyPayroll.toJSON() : monthlyPayroll;
    const user = await authService.getUserById(data.userId, req.headers.authorization);
    data.user = user || { name: 'Unknown', empNo: '' };
    return res.status(200).json(data);
  } catch (error) {
    res.status(500).send(error.message);
  }
}

exports.updateStatus = async(req,res)=>{
const { payrollData, status } = req.body;
  const successEmails = [];
  const failedEmails = [];
  if (!Array.isArray(payrollData) || payrollData.length === 0) {
    return res.status(400).send("Invalid or missing payrollData.");
  }

  if (!status) {
    return res.status(400).send("Status is required.");
  }

  try {
    await sequelize.transaction(async (transaction) => {
      for (const element of payrollData) {
        let mp;
        try {
          // Lock leaves for December if needed
          const payedForDate = new Date(element.payedFor);
          const payrollYear = payedForDate.getFullYear();
          if (element.payedFor.startsWith("December")) {
            await Leave.update(
              { status: 'Locked' },
              {
                where: {
                  startDate: {
                    [Op.gte]: new Date(payrollYear, 0, 1),
                    [Op.lt]: new Date(payrollYear + 1, 0, 1),
                  },
                },
                transaction
              }
            );
          }

          const advanceSalary = await AdvanceSalary.findOne({ where: { userId: element.userId, status: true } });
          if (advanceSalary) {
            advanceSalary.completed += 1;
            if (advanceSalary.duration === advanceSalary.completed) {
              advanceSalary.status = false;
              advanceSalary.completedDate = new Date();
              advanceSalary.closeNote = 'Advance Payment is completed successfully';
            }
            await advanceSalary.save({ transaction });
          }

          // Fetch payroll
          mp = await MonthlyPayroll.findByPk(element.id, {
            transaction,
            include: [
              {
                model: User, as: 'user',
                attributes: ['name', 'empNo', 'email'],
                include: [
                  { model: UserPersonal, as: 'userpersonal', attributes: ['dateOfJoining'] },
                  { model: UserAccount },
                  { model: StatutoryInfo, attributes: ['panNumber', 'uanNumber', 'pfNumber'] },
                  {
                    model: UserPosition,
                    attributes: ['designationId', 'department', 'location'],
                    include: [{ model: Designation,
                      as: 'designation',
                       attributes: ['designationName'] }]
                  }
                ]
              }
            ]
          });

          if (!mp) throw new Error(`Payroll entry with ID ${element.id} not found.`);

          // Update payroll status
          mp.status = status;
          await mp.save({ transaction });
          
          // Create a download link instead of generating PDF immediately
          try {
            const jwt = require('jsonwebtoken');
            const tokenPayload = {
                id: mp.user.id,
                name: mp.user.name,
                email: mp.user.email,
                phoneNumber: mp.user.phoneNumber,
                roleId: mp.user.roleId,
                payedFor: mp.payedFor // ensure this is the correct property for month
            };
            const token = jwt.sign(tokenPayload, process.env.ACCESS_TOKEN_SECRET);

            const downloadUrl = `${req.protocol}://${req.get('host')}/monthlypayroll/download-payslip/${token}`;
            await sendPayrollEmail(mp.user.email, null, `Payslip for - ${mp.payedFor}`, mp.payedFor, mp.user.name, req, downloadUrl);
            
            // Update isSent status and email status
            mp.isSent = true;
            mp.emailStatus = 'Success';
            await mp.save({ transaction });
            
            successEmails.push({
              payrollId: element.id,
              email: mp.user.email,
              name: mp.user.name,
              status: 'Success'
            });
          } catch (err) {
            console.error(`Email failed for ${mp.user.email}:`, err.message);
            // Update email status to Failed
            mp.emailStatus = 'Failed';
            mp.emailError = err.message;
            await mp.save({ transaction });
            
            failedEmails.push({
              payrollId: element.id,
              email: mp.user.email,
              name: mp.user.name,
              status: 'Failed',
              error: `Email failed: ${err.message}`
            });
          }

        } catch (err) {
          console.error(`Error processing payroll for ID ${element.id}:`, err.message);
          failedEmails.push({
            payrollId: element.id,
            email: mp?.user?.email || 'Unknown',
            name: mp?.user?.name || 'Unknown',
            error: err.message
          });
        }
      } // end for
    }); // end transaction

    // Send response
    res.status(200).json({
      message: "Payroll processing completed",
      successCount: successEmails.length,
      failureCount: failedEmails.length,
      success: successEmails,
      failed: failedEmails,
      totalTransactions: payrollData.length
    });

  } catch (error) {
    console.error("Payroll processing transaction failed:", error.message);
    res.status(500).json({
      message: "Payroll processing failed",
      error: error.message
    });
  }
}

let pdf;
try {
  pdf = require('html-pdf');
} catch (e) {
  // html-pdf optional
}

async function generatePDF(html) {
  if (!pdf) {
    try {
      pdf = require('html-pdf');
    } catch (e) {
      throw new Error('PDF generator html-pdf is not installed.');
    }
  }
  return new Promise((resolve, reject) => {
    pdf.create(html, { format: 'A4' }).toBuffer((err, buffer) => {
      if (err) reject(err);
      else resolve(buffer);
    });
  });
}
// Updated sendPayrollEmail to use download links instead of attachments
async function sendPayrollEmail(to, pdfBuffer, subject, payedFor, name, req, downloadUrl) {
  const html = `
    <p>Dear ${name},</p>
    <p>Your payslip for the month of <b>${payedFor}</b> is now available.</p>
    <p>Please click the button below to download your payslip:</p>
    <div style="text-align: center; margin: 30px 0;">
      <a href="${downloadUrl}" style="background-color: #4CAF50; color: white; padding: 12px 20px; text-decoration: none; border-radius: 4px; font-weight: bold;">Download Payslip</a>
    </div>
    <hr style="border: 0; border-top: 1px solid #ccc; margin: 20px 0;">
    <p>Regards,<br/>Payroll Team</p>
  `;

  const emailSubject = subject;
  const fromEmail = process.env.EMAIL_USER;
  const emailPassword = process.env.EMAIL_PASS;
  
  const attachments = [];
  
  // Get token from request or create a system token if not available
  let token = req.headers.authorization?.split(' ')[1];
  try {
    await sendEmail(token, fromEmail, emailPassword, to, emailSubject, html, attachments);
  } catch (emailError) {
    console.error('Email sending failed:', emailError);
    console.error('Error details:', JSON.stringify(emailError, null, 2));
    throw new Error(`Email failed: ${emailError.message}`);
  }
}


exports.sendEmailReport = async (req, res) => {

try {
    const { email, month, payrollData } = req.body; 
    const payroll = JSON.parse(payrollData);
    for (let i = 0; i < payroll.length; i++) {
      const element = payroll[i];
      let mp = await MonthlyPayroll.findByPk(element.id);
      mp.status = 'SendforApproval';
      await mp.save();
    }
    
    let user = await User.findByPk(req.user.id, { include:[ 
      {model: UserPosition, attributes: ['designationId'], include: {
        model: Designation, attributes: ['designationName']
      }},
      {model: Role,
        model: Role,
         attributes: ['roleName']}]
    });
    
    let designation;
    const isSuperOrHr = user.role?.roleName === 'Super Administrator' || user.role?.roleName === 'HR Administrator' || (user.userPosition?.designation?.designationName || '').toUpperCase() === 'HR & ADMINISTRATION MANAGER';
    if(!isSuperOrHr){
      if(!user.userPosition || !user.userPosition.designationId){
        return res.send(`Designation of the sender ${user.name} is not added`)
      }
      designation = user.userPosition.designation.designationName;
    }else{
      designation = user.role.roleName;
    } 
    
    const file = req.file;
    
    
    const html =  `
      <p>Please find the attached payroll Excel file for your review.</p>
        <p>Kindly click the button below to either approve or reject the payroll data as required.</p>
        <div style="text-align: center; margin-top: 20px;">
          <a href="${process.env.BACK_END}/monthlypayroll/approve?month=${month}&id=${req.user.id}" 
            style="
              display: inline-block;
              padding: 10px 20px;
              margin: 5px;
              font-size: 16px;
              color: white;
              background-color: #28a745;
              text-decoration: none;
              border-radius: 5px;
            ">
            Approve
          </a>
          <a href="${process.env.BACK_END}/monthlypayroll/reject?month=${month}&id=${req.user.id}" 
            style="
              display: inline-block;
              padding: 10px 20px;
              margin: 5px;
              font-size: 16px;
              color: white;
              background-color: #dc3545;
              text-decoration: none;
              border-radius: 5px;
            ">
            Reject
          </a>
        </div>
        <br/>
    `
    const emailSubject = `Payroll Data for ${month}`
    const fromEmail = process.env.EMAIL_USER;
    const emailPassword = process.env.EMAIL_PASS;
    const attachments = 
      {
        filename: file.originalname,
        path: file.path,  
      }
    
    const token = req.headers.authorization?.split(' ')[1];
    try {
      await sendEmail(token, fromEmail, emailPassword, email, emailSubject, html, attachments);
    } catch (emailError) {
      console.error('Email sending failed:', emailError);
    }

    fs.unlinkSync(file.path);

    res.send({ message: 'Email sent successfully!' });
  } catch (error) {
    res.send(error.message);
  }
}

exports.approvePayroll = async(req,res)=>{
try {
    const { month, id } = req.query;
    const payrolls = await MonthlyPayroll.findAll({ where: { payedFor: month, status: 'SendforApproval' } });
    if (payrolls.length === 0) {
      return res.send("Already proccesed request")
    }
    payrolls.forEach(async (payroll) => {
      payroll.status = 'Approved';
      await payroll.save();
    });
    const me = `Payroll for ${month} is approved`;
    const route = `/login/payroll/month-end`;

    await createNotification({ id, me, route });
    // const not = await Notification.create({
    //   userId: id, message:`Payroll for ${month} is approved`, isRead: false, route: `/login/payroll/month-end`
    // })
    
    res.send(`Payroll for ${month} is approved`);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
}

exports.rejectPayroll = async(req,res)=>{
try {
    const { month, id } = req.query;
    const payrolls = await MonthlyPayroll.findAll({ where: { payedFor: month, status: 'SendforApproval' } });
    if (payrolls.length === 0) {
      return res.send("Already proccesed request")
    }
    payrolls.forEach(async (payroll) => {
      payroll.status = 'Rejected';
      await payroll.save();
    });
    const me = `Payroll for ${month} is rejected`;
    const route = `/login/payroll/month-end`;

    await createNotification({ id, me, route });
    res.send(`Payroll for ${month} is rejected`);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
}

exports.getYtdReport = async(req,res)=>{
  try {
    const { fromDate, toDate } = req.query;

    if (!fromDate || !toDate) {
      const monthlyPayroll = await MonthlyPayroll.findAll({
        include: [{ model: User, attributes: ['name'] }]
      });
      return res.send(monthlyPayroll);
    }

    const parsedFromDate = new Date(fromDate);
    const parsedToDate = new Date(toDate);

    const monthlyPayroll = await MonthlyPayroll.findAll({
      where: {
        payedAt: {
          [Op.gte]: parsedFromDate, // Use Op instead of sequelize.Op
          [Op.lte]: parsedToDate,
        }
      },
      include: [{ model: User, attributes: ['name'] }] // Include related User model
    });
    res.send(monthlyPayroll);

  } catch (error) {
    res.send(error.message);
  }
}

exports.downloadPayslip = async(req,res)=>{
try {
    const token = req.params.token;

    // -------------------------------
    //   ⛔ NO VERIFICATION (temporary)
    //   Decode JWT payload only
    // -------------------------------
    const base64Payload = token.split(".")[1]; // middle part is payload
    // if (!base64Payload) {
    //   return res.status(400).send("Invalid token format");
    // }

    // Base64URL → Base64
    const normalized = base64Payload.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(Buffer.from(normalized, "base64").toString());

    // --------------------------------
    // Extract data from payload
    // --------------------------------
    const email = payload.email;
    const month = payload.payedFor;

    const user = await User.findOne({ where: { email } });
    const userId = user?.id;

    if (!userId || !email) {
      return res.status(400).send("Invalid token: missing user info");
    }

    const payroll = await MonthlyPayroll.findOne({
      where: { userId, payedFor: month, status: "Locked" },
      include: [
        {
          model: User, as: "user",
          attributes: ["name", "empNo", "email"],
          include: [
            { model: UserPersonal, as: "userpersonal", attributes: ["dateOfJoining"] },
            { model: UserAccount },
            { model: StatutoryInfo, attributes: ["panNumber", "uanNumber", "pfNumber"] },
            {
              model: UserPosition,
              attributes: ["designationId", "department", "location"],
              include: [{ model: Designation,as: 'designation',
                 attributes: ["designationName"] }]
            }
          ]
        }
      ]
    });

    if (!payroll) {
      return res.status(404).send("No approved payroll found");
    }

    // Generate PDF
    const payslipHTML = generatePayslipHTML(payroll);
    const pdfBuffer = await generatePDF(payslipHTML);

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="PaySlip_${payroll.payedFor}_${payroll.user.name}.pdf"`,
      "Content-Length": pdfBuffer.length
    });

    res.end(pdfBuffer);

  } catch (error) {
    console.error("Error generating payslip PDF:", error);
    return res.status(500).send("Error generating payslip.");
  }
}


// Helper function to generate payslip HTML
function generatePayslipHTML(mp) {
  const toNumber = (value) => Number(value) || 0;

  const calculateTotalEarnings = (payroll) =>
    toNumber(payroll.basic) +
    toNumber(payroll.hra) +
    toNumber(payroll.specialAllowance) +
    toNumber(payroll.conveyanceAllowance) +
    toNumber(payroll.lta) +
    toNumber(payroll.ot) +
    toNumber(payroll.incentive) +
    toNumber(payroll.payOut) +
    toNumber(payroll.leaveEncashmentAmount);

  const calculateTotalDeductions = (payroll) =>
    toNumber(payroll.pfDeduction) +
    toNumber(payroll.tds) +
    toNumber(payroll.advanceAmount) +
    toNumber(payroll.leaveDeduction) +
    toNumber(payroll.esi) +
    toNumber(payroll.incentiveDeduction);

  const workingDays = mp.daysInMonth - mp.leaveDays;
  const totalEarnings = calculateTotalEarnings(mp);
  const totalDeductions = calculateTotalDeductions(mp);
  // const amountInWords = convertNumberToWords(netPay);
  const payedForWithoutYear = mp.payedFor.replace(/\s*\d{4}$/, '')
  // Format date
  const payDate = new Date();
  const formattedDate = `${payDate.getDate().toString().padStart(2, '0')}/${(payDate.getMonth() + 1).toString().padStart(2, '0')}/${payDate.getFullYear()}`;
  
  return `
  <!DOCTYPE html>


   <html>
            <head>
              <style>
              body {
                  font-family: Arial, sans-serif;
              }
              .payslip-container {
                  width: 800px;
                  margin-left: 50px;
                  margin-right: 50px;
                  border: 1px solid #000;
                  padding: 20px;
              }
              .header, .footer {
                  text-align: center;
                  font-weight: bold;
              }
              .company-info, .employee-info, .earnings-deductions {
                  width: 100%;
                  border-collapse: collapse;
                  margin-top: 20px;
                  font-size: 12px;
              }
              .company-info td, .employee-info td, .earnings-deductions td {
                  padding: 8px;
                  border: 1px solid #000;
                  font-size: 12px;
              }
              .section-title {
                  font-weight: bold;
                  text-align: center;
                  padding: 10px 0;
              }
              .earnings-deductions th {
                  text-align: left;
                  padding: 8px;
              }
              .net-pay {
                  font-weight: bold;
                  text-align: center;
                  padding: 10px 0;
              }

              .header-row {
                  display: flex;
                  align-items: center; 
              }

              .logo img {
                  max-width: 180px;
                  margin-right: 30px;
                  margin-left: 10px;
              }

              .address {
                  text-align: center;
                  font-size: 14px;
              }

              .address h2{
                  text-align: center; 
                  font-weight: bolder;
              }

              .payslip-title{
                  text-align: center;
                  font-size: 14px;
              }

              .header {
                display: flex;
                justify-content: flex-end; /* Moves content to the right */
                margin-bottom: 20px; /* Adds spacing between button and content */
              }
              
              .download-button {
                background-color: #007bff; /* Customize button color */
                color: white;
                border: none;
                padding: 10px 20px;
                font-size: 14px;
                border-radius: 4px;
                cursor: pointer;
              }
                
              </style>
            </head>
            <body>
            <div class="payroll-container" style="margin-left: 30px; margin-right: 20px;"> 
                      <div class="header-row">
                          <div class="logo">
                              <img src="https://approval-management-data-s3.s3.ap-south-1.amazonaws.com/images/OAC-+LOGO+edited.jpg" alt="Company Logo">
                          </div>
                          <div class="address">
                              <h3>ONBOARD AERO CONSULTANTS PRIVATE LIMITED</h3>
                              <p>13/227, TECHNOLODGE, KAKKOOR P.O., PIRAVOM, ERNAKULAM - 686662</p>
                          </div>
                      </div>
                      <h2 class="payslip-title">Payslip for the month of ${mp.payedFor ?? ''}</h2>
                      <table class="company-info">
                          <tr>
                              <td>
                                <div style="display: flex; align-items: center; width: 100%;">
                                  <span style="flex: 1;">Name</span>
                                  <span style="width: 20px; text-align: center;">:</span>
                                  <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.name ?? ''}</span>
                                </div>
                              </td>
                              <td>
                                <div style="display: flex; align-items: center; width: 100%;">
                                  <span style="flex: 1;">Employee No</span>
                                  <span style="width: 20px; text-align: center;">:</span>
                                  <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.empNo ?? ''}</span>
                                </div>
                              </td>
                            </tr>
                            <tr>
                              <td>
                                <div style="display: flex; align-items: center; width: 100%;">
                                  <span style="flex: 1;">Joining Date</span>
                                  <span style="width: 20px; text-align: center;">:</span>
                                  <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.userpersonal[0]?.dateOfJoining ?? ''}</span>
                                </div>
                              </td>
                              <td>
                                <div style="display: flex; align-items: center; width: 100%;">
                                  <span style="flex: 1;">Bank Name</span>
                                  <span style="width: 20px; text-align: center;">:</span>
                                  <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.useraccount?.bankName ?? ''}</span>
                                </div>
                              </td>
                            </tr>
                          <tr>
                              <td>
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">Designation</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.userPosition?.designation?.designationName ?? ''}</span>
                                    </div>
                              </td>
                              <td>
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">Bank Account No</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.useraccount?.accountNo ?? ''}</span>
                                    </div>
                              </td>
                          </tr>
                          <tr>
                              <td>
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">Department</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.userPosition?.department ?? ''}</span>
                                  </div>
                              </td>
                              <td>
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">PAN Number</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.statutoryinfo?.panNumber ?? ''}</span>
                                  </div>
                              </td>
                          </tr>
                          <tr>
                              <td>
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">Location</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.userPosition?.location ?? ''}</span>
                                  </div>
                              </td>
                              <td>
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">PF No</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.statutoryinfo?.pfNumber ?? ''}</span>
                                  </div>
                              </td>
                          </tr>
                          <tr>
                              <td>
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">Effective Work Days</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${workingDays}</span>
                                  </div>
                              </td>
                              <td>
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">PF UAN</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.user.statutoryinfo?.uanNumber ?? ''}</span>
                                  </div>
                              </td>
                          </tr>
                          <tr>
                              <td> 
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">LOP</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.leaveDays ?? ''}</span>
                                  </div>
                              </td>
                              <td>
                                ${payedForWithoutYear === 'January' ? `
                                  <div style="display: flex; align-items: center; width: 100%;">
                                      <span style="flex: 1;">Earned Leaves</span>
                                      <span style="width: 20px; text-align: center;">:</span>
                                      <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">${mp.leaveEncashment ?? ''}</span>
                                  </div>` : ''
                                }
                              </td>
                          </tr>       
                      </table>

                      <div class="section-title">Earnings and Deductions</div>

                      <table class="earnings-deductions">
                          <thead>
                              <tr>
                                  <th>Earnings</th>
                                  <th></th>
                                  <th>Deductions</th>
                                  <th></th>
                              </tr>
                          </thead>
                          <tbody>
                              <tr>
                                  <td>BASIC</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.basic ?? ''}</td>
                                  <td>PF</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.pfDeduction ?? ''}</td>
                              </tr>
                              <tr>
                                  <td>HRA</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.hra ?? ''}</td>
                                  <td>ESI</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.esi ?? ''}</td>
                              </tr>
                              <tr>
                                  <td>SPECIAL ALLOWANCE</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.specialAllowance ?? ''}</td>
                                  <td>Professional Tax</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.incentiveDeduction ?? ''}</td>
                              </tr>
                              <tr>
                                  <td>CONVEYANCE ALLOWANCE</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.conveyanceAllowance ?? ''}</td>
                                  <td>TDS</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.tds ?? ''}</td>
                              </tr>
                              <tr>
                                  <td>TRAVEL ALLOWANCE</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.lta ?? ''}</td>
                                  <td>LOP</td>
                                  <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.leaveDeduction ?? ''}</td>
                              </tr>
                              <tr>
                                <td>OVER TIME</td>
                                <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.ot ?? ''}</td>
                                <td>Salary Advance</td>
                                <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.advanceSalary ?? ''}</td>
                            </tr>
                            <tr>
                              <td>PAY OUT</td>
                              <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.payOut ?? ''}</td>
                              <td></td>
                              <td></td>
                            </tr>
                            <tr>
                              <td>INCENTIVE</td>
                              <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.incentive ?? ''}</td>
                              <td></td>
                              <td></td>
                            </tr>
                            ${payedForWithoutYear === 'January' ? `
                            <tr>
                              <td>Earned Leave</td>
                              <td style="font-weight: bolder; color: rgb(8, 72, 115);">${mp.leaveEncashmentAmount ?? ''}</td>
                              <td></td>
                              <td></td>
                            </tr>` : ''}

                              <tr>
                                  <td colspan="2"> 
                                      <div style="display: flex; align-items: center; width: 100%;">
                                          <span style="flex: 1;">Total Earnings</span>
                                          <span style="width: 20px; text-align: center;">:</span>
                                          <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">INR ${totalEarnings ?? ''}</span>
                                      </div>
                                  </td>
                                  <td colspan="2"> 
                                      <div style="display: flex; align-items: center; width: 100%;">
                                          <span style="flex: 1;">Total Deductions</span>
                                          <span style="width: 20px; text-align: center;">:</span>
                                          <span style="flex: 1; font-weight: bolder; color: rgb(8, 72, 115);">INR ${totalDeductions ?? ''}</span>
                                      </div>
                                  </td>
                              </tr>
                          </tbody>
                      </table>

                      <div class="net-pay">
                          <p>Net Pay for the month: <a  style="font-weight: bolder; color: rgb(8, 72, 115);">INR ${mp.toPay ?? 0}</a></p>
                      </div>

                      <!-- <div class="footer">
                          <p>This is a system-generated payslip and does not require a signature.</p>
                      </div> -->
                  </div>
            </body>
          </html>
          `;

}